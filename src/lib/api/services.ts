import {
  AdjustmentRecord,
  AlertRecord,
  AuditTrail,
  AuthResponse,
  BomItem,
  Category,
  DashboardSummary,
  IncomingRecord,
  IssueToLine,
  KittingHeader,
  Location,
  Machine,
  Material,
  Model,
  NotificationRecord,
  PartNumber,
  ProductionRequest,
  QrLabel,
  ReturnRecord,
  RoleCode,
  SessionUser,
  StockByLocation,
  StockLock,
  StockMovement,
  StockSummary,
  Supplier,
  TraceDetail,
  TraceHeader,
  UsageRecord,
  User,
} from '../../types/mms';
import { AppError } from './errors';
import { assertLineScope, assertPermission, getPermissionsForRole } from './rbac';
import {
  ADJUSTMENT_APPROVAL_THRESHOLD,
  assertKittingTransition,
  assertPrTransition,
  assertQrTransition,
  computeAvailableForLot,
  computeLockedQtyForLot,
  formatDocNo,
  formatQrCode,
  isKittingReadyToClose,
  REPRINT_REASON_THRESHOLD,
  sortLotsFifo,
} from './rules';
import { MmsDatabaseState } from './seed';
import { getDb, makeId, runInTransaction } from './store';

function appendAudit(
  db: MmsDatabaseState,
  user: SessionUser,
  action: string,
  entity: string,
  entityId: string,
  before?: unknown,
  after?: unknown
): void {
  // BR-80, BR-81: Append-only audit trail
  db.sequences.audit += 1;
  db.auditTrails.unshift({
    id: db.sequences.audit,
    userId: user.id,
    username: user.username,
    action,
    entity,
    entityId,
    before: before ? structuredClone(before) : undefined,
    after: after ? structuredClone(after) : undefined,
    at: new Date().toISOString(),
  });
}

function toSessionUser(db: MmsDatabaseState, user: User): SessionUser {
  const role = db.roles.find((r) => r.id === user.roleId);
  const line = user.assignedLineId
    ? db.locations.find((l) => l.id === user.assignedLineId)
    : null;
  return {
    ...user,
    roleName: role?.name ?? user.roleCode,
    permissions: getPermissionsForRole(user.roleCode),
    assignedLineName: line ? `${line.code} — ${line.name}` : null,
  };
}

function evaluateLowStockAlert(db: MmsDatabaseState, partNumberId: string): void {
  // BR-26, BR-90: Check min_stock & notify PPIC + Warehouse
  const part = db.partNumbers.find((p) => p.id === partNumberId);
  if (!part) return;
  const totalOnHand = db.stockByLocation
    .filter((s) => s.partNumberId === partNumberId)
    .reduce((acc, s) => acc + s.qty, 0);
  const mat = db.materials.find((m) => m.id === part.materialId);
  const uom = mat?.uom ?? 'PCS';
  const existingOpen = db.alerts.find(
    (a) => a.partNumberId === partNumberId && a.type === 'LOW_STOCK' && !a.isResolved
  );

  if (totalOnHand < part.minStock) {
    if (!existingOpen) {
      const alertId = makeId('alrt');
      const now = new Date().toISOString();
      const severity = totalOnHand <= part.minStock * 0.5 ? 'CRITICAL' : 'WARNING';
      const message = `Stok ${part.partNo} (${totalOnHand} ${uom}) di bawah minimum stok (${part.minStock} ${uom}).`;
      db.alerts.unshift({
        id: alertId,
        type: 'LOW_STOCK',
        partNumberId,
        message,
        severity,
        isResolved: false,
        createdAt: now,
      });
      const recipients = db.users.filter(
        (u) => u.isActive && (u.roleCode === 'PPIC' || u.roleCode === 'WAREHOUSE' || u.roleCode === 'ADMIN')
      );
      for (const recipient of recipients) {
        db.notifications.unshift({
          id: makeId('ntf'),
          userId: recipient.id,
          alertId,
          title: `Stok Minimum Terlampaui: ${part.partNo}`,
          body: message,
          isRead: false,
          createdAt: now,
        });
      }
    } else {
      existingOpen.message = `Stok ${part.partNo} (${totalOnHand} ${uom}) di bawah minimum stok (${part.minStock} ${uom}).`;
    }
  } else if (existingOpen) {
    existingOpen.isResolved = true;
  }
}

// ============================================================================
// AUTH SERVICES (§2)
// ============================================================================
export function login(username: string, _password: string): AuthResponse {
  const db = getDb();
  const cleanUsername = username.trim().toLowerCase();
  const user = db.users.find(
    (u) => u.username.toLowerCase() === cleanUsername && u.isActive
  );
  if (!user) {
    throw new AppError('UNAUTHORIZED', 'Username tidak ditemukan atau akun nonaktif.', 401);
  }
  const sessionUser = toSessionUser(db, user);
  return {
    accessToken: `mock-jwt-${user.id}-${Date.now()}`,
    refreshToken: `mock-refresh-${user.id}-${Date.now()}`,
    user: sessionUser,
  };
}

export function getMe(userId: string): SessionUser {
  const db = getDb();
  const user = db.users.find((u) => u.id === userId && u.isActive);
  if (!user) {
    throw new AppError('UNAUTHORIZED', 'User tidak valid atau nonaktif.', 401);
  }
  return toSessionUser(db, user);
}

// ============================================================================
// DASHBOARD SUMMARY (§9)
// ============================================================================
export function getDashboardSummary(user: SessionUser | null): DashboardSummary {
  assertPermission(user, 'traceability:read');
  const db = getDb();
  const stockList = getStockOverview(user);
  const totalOnHand = stockList.reduce((acc, s) => acc + s.qtyOnHand, 0);
  const shortageItems = stockList.filter((s) => s.qtyOnHand < s.minStock);
  const openPrCount = db.productionRequests.filter(
    (pr) => pr.status !== 'CLOSED' && pr.status !== 'CANCELLED'
  ).length;
  const kittedReadyCount = db.kittings.filter((k) => k.status === 'KITTED').length;

  const lines = db.locations.filter((l) => l.type === 'LINE' && l.isActive);
  const usageByLine = lines.map((line) => {
    const lineIssues = db.issues.filter((i) => i.lineId === line.id);
    const lineIssueIds = new Set(lineIssues.map((i) => i.id));
    const totalQty = db.usages
      .filter((u) => lineIssueIds.has(u.issueId))
      .reduce((acc, u) => acc + u.qty, 0);
    return {
      lineCode: line.code,
      lineName: line.name,
      totalQty,
      issueCount: lineIssues.length,
    };
  });

  const nowMs = Date.now();
  const buckets = [
    { bucket: '0–15 Hari', qty: 0, lotCount: 0 },
    { bucket: '16–30 Hari', qty: 0, lotCount: 0 },
    { bucket: '31–60 Hari', qty: 0, lotCount: 0 },
    { bucket: '> 60 Hari', qty: 0, lotCount: 0 },
  ];
  for (const sbl of db.stockByLocation) {
    if (sbl.qty <= 0) continue;
    const days = Math.max(0, Math.floor((nowMs - new Date(sbl.receivedAt).getTime()) / 86400000));
    const idx = days <= 15 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : 3;
    buckets[idx].qty += sbl.qty;
    buckets[idx].lotCount += 1;
  }

  const recentEvents = db.stockMovements.slice(0, 8).map((m) => {
    const part = db.partNumbers.find((p) => p.id === m.partNumberId);
    const loc = db.locations.find((l) => l.id === (m.toLocationId ?? m.fromLocationId));
    const actor = db.users.find((u) => u.id === m.createdBy);
    return {
      id: m.id,
      type: m.type,
      partNo: part?.partNo ?? m.partNumberId,
      qty: m.qty,
      locationName: loc?.code ?? '-',
      qrCode: m.qrCode,
      createdAt: m.createdAt,
      userName: actor?.fullName ?? 'Sistem',
    };
  });

  return {
    totalOnHand,
    totalParts: db.partNumbers.filter((p) => p.isActive).length,
    shortageCount: shortageItems.length,
    openPrCount,
    issuedTodayCount: db.issues.length,
    kittedReadyCount,
    usageByLine,
    agingBuckets: buckets,
    shortageItems,
    recentEvents,
  };
}

// ============================================================================
// MASTER DATA SERVICES (§3)
// ============================================================================
export function listMasterData(user: SessionUser | null) {
  assertPermission(user, 'master:read');
  const db = getDb();
  return {
    categories: db.categories,
    suppliers: db.suppliers,
    materials: db.materials,
    partNumbers: db.partNumbers,
    locations: db.locations,
    machines: db.machines,
    models: db.models,
    boms: db.boms,
  };
}

export function upsertPartNumber(
  user: SessionUser | null,
  input: Omit<PartNumber, 'id'> & { id?: string }
): PartNumber {
  assertPermission(user, 'master:write');
  return runInTransaction((db) => {
    if (!input.partNo.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Part Number wajib diisi.', 400);
    }
    if (input.minStock < 0) {
      throw new AppError('VALIDATION_ERROR', 'Minimum stok tidak boleh negatif.', 400);
    }
    const duplicate = db.partNumbers.find(
      (p) => p.partNo.toLowerCase() === input.partNo.trim().toLowerCase() && p.id !== input.id
    );
    if (duplicate) {
      throw new AppError('CONFLICT', `Part Number ${input.partNo} sudah terdaftar.`, 409);
    }

    if (input.id) {
      const idx = db.partNumbers.findIndex((p) => p.id === input.id);
      if (idx === -1) throw new AppError('NOT_FOUND', 'Part Number tidak ditemukan.', 404);
      const before = db.partNumbers[idx];
      const updated: PartNumber = { ...before, ...input, partNo: input.partNo.trim() };
      db.partNumbers[idx] = updated;
      evaluateLowStockAlert(db, updated.id);
      appendAudit(db, user, 'UPDATE_PART_NUMBER', 'm_part_number', updated.id, before, updated);
      return updated;
    }

    const created: PartNumber = {
      id: makeId('pn'),
      partNo: input.partNo.trim(),
      materialId: input.materialId,
      description: input.description.trim(),
      minStock: Number(input.minStock),
      isSerialized: Boolean(input.isSerialized),
      isActive: input.isActive ?? true,
    };
    db.partNumbers.unshift(created);
    appendAudit(db, user, 'CREATE_PART_NUMBER', 'm_part_number', created.id, undefined, created);
    return created;
  });
}

export function deactivatePartNumber(user: SessionUser | null, id: string): PartNumber {
  assertPermission(user, 'master:write');
  return runInTransaction((db) => {
    const part = db.partNumbers.find((p) => p.id === id);
    if (!part) throw new AppError('NOT_FOUND', 'Part Number tidak ditemukan.', 404);
    const before = { ...part };
    // BR-82: Soft delete jika sudah dipakai transaksi (selalu soft delete untuk menjaga riwayat)
    part.isActive = false;
    appendAudit(db, user, 'DEACTIVATE_PART_NUMBER', 'm_part_number', id, before, part);
    return part;
  });
}

export function upsertMaterial(
  user: SessionUser | null,
  input: Omit<Material, 'id'> & { id?: string }
): Material {
  assertPermission(user, 'master:write');
  return runInTransaction((db) => {
    if (!input.code.trim() || !input.name.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Kode dan nama material wajib diisi.', 400);
    }
    if (input.id) {
      const idx = db.materials.findIndex((m) => m.id === input.id);
      if (idx === -1) throw new AppError('NOT_FOUND', 'Material tidak ditemukan.', 404);
      const before = db.materials[idx];
      const updated = { ...before, ...input, code: input.code.trim(), name: input.name.trim() };
      db.materials[idx] = updated;
      appendAudit(db, user, 'UPDATE_MATERIAL', 'm_material', updated.id, before, updated);
      return updated;
    }
    const created: Material = {
      id: makeId('mat'),
      code: input.code.trim(),
      name: input.name.trim(),
      categoryId: input.categoryId,
      supplierId: input.supplierId,
      uom: input.uom || 'PCS',
      isActive: input.isActive ?? true,
    };
    db.materials.unshift(created);
    appendAudit(db, user, 'CREATE_MATERIAL', 'm_material', created.id, undefined, created);
    return created;
  });
}

export function upsertSupplier(
  user: SessionUser | null,
  input: Omit<Supplier, 'id'> & { id?: string }
): Supplier {
  assertPermission(user, 'master:write');
  return runInTransaction((db) => {
    if (!input.code.trim() || !input.name.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Kode dan nama supplier wajib diisi.', 400);
    }
    if (input.id) {
      const idx = db.suppliers.findIndex((s) => s.id === input.id);
      if (idx === -1) throw new AppError('NOT_FOUND', 'Supplier tidak ditemukan.', 404);
      const before = db.suppliers[idx];
      const updated = { ...before, ...input };
      db.suppliers[idx] = updated;
      appendAudit(db, user, 'UPDATE_SUPPLIER', 'm_supplier', updated.id, before, updated);
      return updated;
    }
    const created: Supplier = {
      id: makeId('sup'),
      code: input.code.trim(),
      name: input.name.trim(),
      contact: input.contact.trim(),
      isActive: input.isActive ?? true,
    };
    db.suppliers.unshift(created);
    appendAudit(db, user, 'CREATE_SUPPLIER', 'm_supplier', created.id, undefined, created);
    return created;
  });
}

export function upsertLocation(
  user: SessionUser | null,
  input: Omit<Location, 'id'> & { id?: string }
): Location {
  assertPermission(user, 'master:write');
  return runInTransaction((db) => {
    if (!input.code.trim() || !input.name.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Kode dan nama lokasi wajib diisi.', 400);
    }
    if (input.id) {
      const idx = db.locations.findIndex((l) => l.id === input.id);
      if (idx === -1) throw new AppError('NOT_FOUND', 'Lokasi tidak ditemukan.', 404);
      const before = db.locations[idx];
      const updated = { ...before, ...input };
      db.locations[idx] = updated;
      appendAudit(db, user, 'UPDATE_LOCATION', 'm_location', updated.id, before, updated);
      return updated;
    }
    const created: Location = {
      id: makeId('loc'),
      code: input.code.trim(),
      name: input.name.trim(),
      type: input.type,
      parentId: input.parentId ?? null,
      isActive: input.isActive ?? true,
    };
    db.locations.unshift(created);
    appendAudit(db, user, 'CREATE_LOCATION', 'm_location', created.id, undefined, created);
    return created;
  });
}

export function upsertMachine(
  user: SessionUser | null,
  input: Omit<Machine, 'id'> & { id?: string }
): Machine {
  assertPermission(user, 'master:write');
  return runInTransaction((db) => {
    if (!input.code.trim() || !input.name.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Kode dan nama mesin wajib diisi.', 400);
    }
    if (input.id) {
      const idx = db.machines.findIndex((m) => m.id === input.id);
      if (idx === -1) throw new AppError('NOT_FOUND', 'Mesin tidak ditemukan.', 404);
      const before = db.machines[idx];
      const updated = { ...before, ...input };
      db.machines[idx] = updated;
      appendAudit(db, user, 'UPDATE_MACHINE', 'm_machine', updated.id, before, updated);
      return updated;
    }
    const created: Machine = {
      id: makeId('mch'),
      code: input.code.trim(),
      name: input.name.trim(),
      lineLocationId: input.lineLocationId,
      isActive: input.isActive ?? true,
    };
    db.machines.unshift(created);
    appendAudit(db, user, 'CREATE_MACHINE', 'm_machine', created.id, undefined, created);
    return created;
  });
}

export function upsertModel(
  user: SessionUser | null,
  input: Omit<Model, 'id'> & { id?: string }
): Model {
  assertPermission(user, 'master:write');
  return runInTransaction((db) => {
    if (!input.code.trim() || !input.name.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Kode dan nama model wajib diisi.', 400);
    }
    if (input.id) {
      const idx = db.models.findIndex((m) => m.id === input.id);
      if (idx === -1) throw new AppError('NOT_FOUND', 'Model tidak ditemukan.', 404);
      const before = db.models[idx];
      const updated = { ...before, ...input };
      db.models[idx] = updated;
      appendAudit(db, user, 'UPDATE_MODEL', 'm_model', updated.id, before, updated);
      return updated;
    }
    const created: Model = {
      id: makeId('mod'),
      code: input.code.trim(),
      name: input.name.trim(),
      isActive: input.isActive ?? true,
    };
    db.models.unshift(created);
    appendAudit(db, user, 'CREATE_MODEL', 'm_model', created.id, undefined, created);
    return created;
  });
}

export function upsertBomItem(
  user: SessionUser | null,
  input: Omit<BomItem, 'id'> & { id?: string }
): BomItem {
  assertPermission(user, 'master:write');
  return runInTransaction((db) => {
    if (input.qtyPer <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Qty per unit harus lebih besar dari 0.', 400);
    }
    const dup = db.boms.find(
      (b) =>
        b.modelId === input.modelId &&
        b.partNumberId === input.partNumberId &&
        b.id !== input.id
    );
    if (dup) {
      throw new AppError('CONFLICT', 'Part Number sudah ada pada BOM model ini.', 409);
    }
    if (input.id) {
      const idx = db.boms.findIndex((b) => b.id === input.id);
      if (idx === -1) throw new AppError('NOT_FOUND', 'Item BOM tidak ditemukan.', 404);
      const before = db.boms[idx];
      const updated = { ...before, ...input };
      db.boms[idx] = updated;
      appendAudit(db, user, 'UPDATE_BOM', 'm_bom', updated.id, before, updated);
      return updated;
    }
    const created: BomItem = {
      id: makeId('bom'),
      modelId: input.modelId,
      partNumberId: input.partNumberId,
      qtyPer: Number(input.qtyPer),
      refDesignator: input.refDesignator.trim(),
    };
    db.boms.push(created);
    appendAudit(db, user, 'CREATE_BOM', 'm_bom', created.id, undefined, created);
    return created;
  });
}

export function deleteBomItem(user: SessionUser | null, bomId: string): void {
  assertPermission(user, 'master:write');
  runInTransaction((db) => {
    const idx = db.boms.findIndex((b) => b.id === bomId);
    if (idx === -1) throw new AppError('NOT_FOUND', 'Item BOM tidak ditemukan.', 404);
    const before = db.boms[idx];
    db.boms.splice(idx, 1);
    appendAudit(db, user, 'DELETE_BOM', 'm_bom', bomId, before, undefined);
  });
}

export function importPartNumbersBulk(
  user: SessionUser | null,
  rows: Array<{ partNo: string; materialCode?: string; description: string; minStock: number; uom?: string }>
): { imported: number; updated: number } {
  assertPermission(user, 'master:write');
  return runInTransaction((db) => {
    let imported = 0;
    let updated = 0;
    for (const row of rows) {
      if (!row.partNo?.trim()) continue;
      const cleanPart = row.partNo.trim();
      const existing = db.partNumbers.find(
        (p) => p.partNo.toLowerCase() === cleanPart.toLowerCase()
      );
      if (existing) {
        existing.description = row.description?.trim() || existing.description;
        existing.minStock = Number.isFinite(Number(row.minStock))
          ? Math.max(0, Number(row.minStock))
          : existing.minStock;
        updated += 1;
      } else {
        const matId =
          db.materials.find((m) => m.code === row.materialCode)?.id ?? db.materials[0]?.id;
        if (!matId) continue;
        db.partNumbers.unshift({
          id: makeId('pn'),
          partNo: cleanPart,
          materialId: matId,
          description: row.description?.trim() || cleanPart,
          minStock: Math.max(0, Number(row.minStock) || 0),
          isSerialized: false,
          isActive: true,
        });
        imported += 1;
      }
    }
    appendAudit(db, user, 'IMPORT_PART_NUMBERS', 'm_part_number', 'bulk', undefined, {
      imported,
      updated,
    });
    return { imported, updated };
  });
}

export function logMasterExport(user: SessionUser | null, resource: string): void {
  assertPermission(user, 'master:read');
  runInTransaction((db) => {
    appendAudit(db, user, 'EXPORT_EXCEL', resource, 'export', undefined, { format: 'xlsx' });
  });
}

// ============================================================================
// INCOMING & STOCK SERVICES (§4)
// ============================================================================
export function listIncoming(user: SessionUser | null): IncomingRecord[] {
  assertPermission(user, 'incoming:read');
  return getDb().incoming;
}

export function createIncoming(
  user: SessionUser | null,
  input: {
    supplierId: string;
    partNumberId: string;
    lotNo: string;
    qty: number;
    locationId: string;
    serialNos?: string[];
  }
): IncomingRecord {
  assertPermission(user, 'incoming:write');
  return runInTransaction((db) => {
    if (!input.lotNo.trim()) {
      throw new AppError('LOT_REQUIRED', 'Lot / Batch wajib diisi saat incoming.', 400);
    }
    if (!Number.isFinite(input.qty) || input.qty <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Qty incoming harus lebih besar dari 0.', 400);
    }
    const loc = db.locations.find((l) => l.id === input.locationId && l.isActive);
    if (!loc || loc.type !== 'WAREHOUSE') {
      throw new AppError(
        'INVALID_LOCATION_TYPE',
        'Lokasi simpan incoming harus bertipe WAREHOUSE.',
        400
      );
    }
    const part = db.partNumbers.find((p) => p.id === input.partNumberId && p.isActive);
    if (!part) throw new AppError('NOT_FOUND', 'Part Number tidak ditemukan.', 404);

    db.sequences.inc += 1;
    const now = new Date();
    const nowIso = now.toISOString();
    const docNo = formatDocNo('INC', now, db.sequences.inc);
    const cleanLot = input.lotNo.trim();

    const rec: IncomingRecord = {
      id: makeId('inc'),
      docNo,
      supplierId: input.supplierId,
      partNumberId: input.partNumberId,
      lotNo: cleanLot,
      qty: Number(input.qty),
      locationId: input.locationId,
      serialNos: input.serialNos?.filter((s) => s.trim().length > 0),
      receivedAt: nowIso,
      createdBy: user.id,
    };
    db.incoming.unshift(rec);

    const existingSbl = db.stockByLocation.find(
      (s) =>
        s.partNumberId === input.partNumberId &&
        s.locationId === input.locationId &&
        s.lotNo === cleanLot
    );
    if (existingSbl) {
      existingSbl.qty += Number(input.qty);
    } else {
      db.stockByLocation.push({
        id: makeId('sbl'),
        partNumberId: input.partNumberId,
        locationId: input.locationId,
        lotNo: cleanLot,
        qty: Number(input.qty),
        receivedAt: nowIso,
      });
    }

    if (rec.serialNos && rec.serialNos.length > 0) {
      for (const sn of rec.serialNos) {
        db.stockSerials.push({
          id: makeId('ser'),
          partNumberId: input.partNumberId,
          serialNo: sn.trim(),
          locationId: input.locationId,
          status: 'IN_STOCK',
        });
      }
    }

    db.stockMovements.unshift({
      id: makeId('mov'),
      type: 'INCOMING',
      partNumberId: input.partNumberId,
      lotNo: cleanLot,
      qty: Number(input.qty),
      toLocationId: input.locationId,
      refType: 'INCOMING',
      refId: rec.id,
      createdBy: user.id,
      createdAt: nowIso,
    });

    evaluateLowStockAlert(db, input.partNumberId);
    appendAudit(db, user, 'CREATE_INCOMING', 't_incoming', rec.id, undefined, rec);
    return rec;
  });
}

export function getStockOverview(user: SessionUser | null): StockSummary[] {
  assertPermission(user, 'stock:read');
  const db = getDb();
  return db.partNumbers
    .filter((p) => p.isActive)
    .map((part) => {
      const mat = db.materials.find((m) => m.id === part.materialId);
      const lots = db.stockByLocation.filter((s) => s.partNumberId === part.id);
      const qtyOnHand = lots.reduce((acc, l) => acc + l.qty, 0);
      const qtyLocked = lots.reduce(
        (acc, l) => acc + computeLockedQtyForLot(l.id, db.stockLocks),
        0
      );
      return {
        partNumberId: part.id,
        partNo: part.partNo,
        description: part.description,
        uom: mat?.uom ?? 'PCS',
        minStock: part.minStock,
        qtyOnHand,
        qtyLocked,
        qtyAvailable: Math.max(0, qtyOnHand - qtyLocked),
        updatedAt: lots[0]?.receivedAt ?? new Date().toISOString(),
      };
    });
}

export function getStockByLocation(
  user: SessionUser | null,
  filters?: { locationId?: string; partNumberId?: string }
): Array<
  StockByLocation & {
    partNo: string;
    locationCode: string;
    locationName: string;
    locationType: string;
    uom: string;
    qtyLocked: number;
    qtyAvailable: number;
    isFifoRecommended: boolean;
  }
> {
  assertPermission(user, 'stock:read');
  const db = getDb();

  // Compute oldest lot per partNumberId for FIFO badge (BR-25)
  const oldestLotByPart = new Map<string, string>();
  for (const part of db.partNumbers) {
    const partLots = sortLotsFifo(
      db.stockByLocation.filter(
        (s) => s.partNumberId === part.id && computeAvailableForLot(s, db.stockLocks) > 0
      )
    );
    if (partLots.length > 0) {
      oldestLotByPart.set(part.id, partLots[0].id);
    }
  }

  return sortLotsFifo(db.stockByLocation)
    .filter((s) => {
      if (s.qty <= 0) return false;
      if (filters?.locationId && s.locationId !== filters.locationId) return false;
      if (filters?.partNumberId && s.partNumberId !== filters.partNumberId) return false;
      return true;
    })
    .map((s) => {
      const part = db.partNumbers.find((p) => p.id === s.partNumberId);
      const mat = db.materials.find((m) => m.id === part?.materialId);
      const loc = db.locations.find((l) => l.id === s.locationId);
      const qtyLocked = computeLockedQtyForLot(s.id, db.stockLocks);
      return {
        ...s,
        partNo: part?.partNo ?? s.partNumberId,
        locationCode: loc?.code ?? '-',
        locationName: loc?.name ?? '-',
        locationType: loc?.type ?? 'WAREHOUSE',
        uom: mat?.uom ?? 'PCS',
        qtyLocked,
        qtyAvailable: Math.max(0, s.qty - qtyLocked),
        isFifoRecommended: oldestLotByPart.get(s.partNumberId) === s.id,
      };
    });
}

export function adjustStock(
  user: SessionUser | null,
  input: {
    partNumberId: string;
    locationId: string;
    lotNo: string;
    qtyDiff: number;
    reason: string;
  }
): AdjustmentRecord {
  assertPermission(user, 'stock:adjust');
  return runInTransaction((db) => {
    // BR-24: Adjustment wajib alasan; selisih besar butuh approval Admin
    if (!input.reason.trim()) {
      throw new AppError('REASON_REQUIRED', 'Alasan penyesuaian stok wajib diisi.', 400);
    }
    if (!Number.isFinite(input.qtyDiff) || input.qtyDiff === 0) {
      throw new AppError('VALIDATION_ERROR', 'Selisih qty adjustment tidak boleh 0.', 400);
    }
    if (
      Math.abs(input.qtyDiff) >= ADJUSTMENT_APPROVAL_THRESHOLD &&
      user.roleCode !== 'ADMIN'
    ) {
      throw new AppError(
        'FORBIDDEN',
        `Selisih adjustment >= ${ADJUSTMENT_APPROVAL_THRESHOLD} membutuhkan hak akses/approval Admin (BR-24).`,
        403
      );
    }

    const cleanLot = input.lotNo.trim();
    if (!cleanLot) {
      throw new AppError('LOT_REQUIRED', 'Nomor Lot wajib diisi.', 400);
    }

    const existing = db.stockByLocation.find(
      (s) =>
        s.partNumberId === input.partNumberId &&
        s.locationId === input.locationId &&
        s.lotNo === cleanLot
    );
    const currentQty = existing?.qty ?? 0;
    const newQty = currentQty + Number(input.qtyDiff);
    if (newQty < 0) {
      throw new AppError(
        'INSUFFICIENT_STOCK',
        `Stok tidak boleh negatif setelah adjustment (tersedia: ${currentQty}, selisih: ${input.qtyDiff}).`,
        409
      );
    }

    const before = existing ? { ...existing } : { qty: 0 };
    const nowIso = new Date().toISOString();
    if (existing) {
      existing.qty = newQty;
    } else {
      db.stockByLocation.push({
        id: makeId('sbl'),
        partNumberId: input.partNumberId,
        locationId: input.locationId,
        lotNo: cleanLot,
        qty: newQty,
        receivedAt: nowIso,
      });
    }

    const adj: AdjustmentRecord = {
      id: makeId('adj'),
      partNumberId: input.partNumberId,
      locationId: input.locationId,
      lotNo: cleanLot,
      qtyDiff: Number(input.qtyDiff),
      reason: input.reason.trim(),
      approvedBy: Math.abs(input.qtyDiff) >= ADJUSTMENT_APPROVAL_THRESHOLD ? user.id : null,
      createdBy: user.id,
      createdAt: nowIso,
    };
    db.adjustments.unshift(adj);

    db.stockMovements.unshift({
      id: makeId('mov'),
      type: 'ADJUSTMENT',
      partNumberId: input.partNumberId,
      lotNo: cleanLot,
      qty: Number(input.qtyDiff),
      toLocationId: input.locationId,
      refType: 'ADJUSTMENT',
      refId: adj.id,
      createdBy: user.id,
      createdAt: nowIso,
    });

    evaluateLowStockAlert(db, input.partNumberId);
    appendAudit(db, user, 'STOCK_ADJUSTMENT', 't_adjustment', adj.id, before, {
      newQty,
      reason: adj.reason,
    });
    return adj;
  });
}

export function createStockLock(
  user: SessionUser | null,
  input: { stockByLocationId: string; qty: number; reason: string }
): StockLock {
  assertPermission(user, 'stock:lock');
  return runInTransaction((db) => {
    if (!input.reason.trim()) {
      throw new AppError('REASON_REQUIRED', 'Alasan kunci stok wajib diisi.', 400);
    }
    const sbl = db.stockByLocation.find((s) => s.id === input.stockByLocationId);
    if (!sbl) throw new AppError('NOT_FOUND', 'Stok lokasi/lot tidak ditemukan.', 404);
    const available = computeAvailableForLot(sbl, db.stockLocks);
    if (input.qty <= 0 || input.qty > available) {
      throw new AppError(
        'INSUFFICIENT_STOCK',
        `Qty kunci (${input.qty}) melebihi stok tersedia (${available}).`,
        409
      );
    }
    const lock: StockLock = {
      id: makeId('lock'),
      stockByLocationId: input.stockByLocationId,
      qty: Number(input.qty),
      reason: input.reason.trim(),
      refType: 'MANUAL_LOCK',
      lockedAt: new Date().toISOString(),
      releasedAt: null,
    };
    db.stockLocks.unshift(lock);
    appendAudit(db, user, 'LOCK_STOCK', 't_stock_lock', lock.id, undefined, lock);
    return lock;
  });
}

export function releaseStockLock(user: SessionUser | null, lockId: string): StockLock {
  assertPermission(user, 'stock:lock');
  return runInTransaction((db) => {
    const lock = db.stockLocks.find((l) => l.id === lockId);
    if (!lock) throw new AppError('NOT_FOUND', 'Data kunci stok tidak ditemukan.', 404);
    if (lock.releasedAt) {
      throw new AppError('CONFLICT', 'Kunci stok sudah dilepas sebelumnya.', 409);
    }
    const before = { ...lock };
    lock.releasedAt = new Date().toISOString();
    appendAudit(db, user, 'RELEASE_STOCK_LOCK', 't_stock_lock', lock.id, before, lock);
    return lock;
  });
}

export function listStockMovements(user: SessionUser | null): StockMovement[] {
  assertPermission(user, 'stock:read');
  return getDb().stockMovements;
}

export function listStockLocks(user: SessionUser | null): StockLock[] {
  assertPermission(user, 'stock:read');
  return getDb().stockLocks;
}

// ============================================================================
// PRODUCTION REQUEST SERVICES (§5)
// ============================================================================
export function listProductionRequests(user: SessionUser | null): ProductionRequest[] {
  assertPermission(user, 'pr:read');
  const db = getDb();
  if (user.roleCode === 'LINE' && user.assignedLineId) {
    return db.productionRequests.filter((pr) => pr.lineId === user.assignedLineId);
  }
  return db.productionRequests;
}

export function getProductionRequestDetail(user: SessionUser | null, prId: string) {
  assertPermission(user, 'pr:read');
  const db = getDb();
  const pr = db.productionRequests.find((p) => p.id === prId);
  if (!pr) throw new AppError('NOT_FOUND', 'Production Request tidak ditemukan.', 404);
  assertLineScope(user, pr.lineId);

  const prKittings = db.kittings.filter(
    (k) => k.prId === pr.id && k.status !== 'CANCELLED'
  );
  const itemProgress = pr.items.map((item) => {
    const qtyKittedTotal = prKittings.reduce((acc, k) => {
      const sumInKit = k.items
        .filter((d) => d.partNumberId === item.partNumberId)
        .reduce((s, d) => s + d.qtyKitted, 0);
      return acc + sumInKit;
    }, 0);
    const qtyKittedFinalized = prKittings
      .filter((k) => k.status !== 'DRAFT')
      .reduce((acc, k) => {
        const sumInKit = k.items
          .filter((d) => d.partNumberId === item.partNumberId)
          .reduce((s, d) => s + d.qtyKitted, 0);
        return acc + sumInKit;
      }, 0);
    return {
      ...item,
      qtyKittedTotal,
      qtyKittedFinalized,
      qtyRemaining: Math.max(0, item.qtyRequest - qtyKittedTotal),
    };
  });

  return { pr, itemProgress, kittings: db.kittings.filter((k) => k.prId === pr.id) };
}

export function createProductionRequest(
  user: SessionUser | null,
  input: {
    modelId: string;
    lineId: string;
    workOrder: string;
    qtyPlan: number;
    needDate: string;
    items: Array<{ partNumberId: string; qtyRequest: number }>;
  }
): ProductionRequest {
  assertPermission(user, 'pr:write');
  return runInTransaction((db) => {
    if (!input.workOrder.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Work Order wajib diisi.', 400);
    }
    if (input.items.length === 0) {
      throw new AppError('VALIDATION_ERROR', 'Minimal 1 item part wajib diisi.', 400);
    }
    const modelBoms = db.boms.filter((b) => b.modelId === input.modelId);
    for (const item of input.items) {
      if (item.qtyRequest <= 0) {
        throw new AppError('VALIDATION_ERROR', 'Qty request harus lebih dari 0.', 400);
      }
      if (!modelBoms.some((b) => b.partNumberId === item.partNumberId)) {
        throw new AppError(
          'PART_NOT_IN_BOM',
          'Part Number tidak terdaftar di BOM model yang dipilih.',
          409
        );
      }
    }

    db.sequences.pr += 1;
    const now = new Date();
    const prId = makeId('pr');
    const pr: ProductionRequest = {
      id: prId,
      prNo: formatDocNo('PR', now, db.sequences.pr),
      modelId: input.modelId,
      lineId: input.lineId,
      workOrder: input.workOrder.trim(),
      qtyPlan: Number(input.qtyPlan),
      needDate: input.needDate,
      status: 'DRAFT',
      createdBy: user.id,
      createdAt: now.toISOString(),
      items: input.items.map((i) => ({
        id: makeId('pri'),
        prId,
        partNumberId: i.partNumberId,
        qtyRequest: Number(i.qtyRequest),
      })),
    };
    db.productionRequests.unshift(pr);
    appendAudit(db, user, 'CREATE_PR', 't_pr', pr.id, undefined, pr);
    return pr;
  });
}

export function updateProductionRequest(
  user: SessionUser | null,
  prId: string,
  input: {
    workOrder: string;
    qtyPlan: number;
    needDate: string;
    items: Array<{ partNumberId: string; qtyRequest: number }>;
  }
): ProductionRequest {
  assertPermission(user, 'pr:write');
  return runInTransaction((db) => {
    const pr = db.productionRequests.find((p) => p.id === prId);
    if (!pr) throw new AppError('NOT_FOUND', 'Production Request tidak ditemukan.', 404);
    // BR-30: Hanya status DRAFT yang boleh diubah/dihapus
    if (pr.status !== 'DRAFT') {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        'Hanya PR berstatus DRAFT yang boleh diubah (BR-30).',
        409
      );
    }
    const modelBoms = db.boms.filter((b) => b.modelId === pr.modelId);
    for (const item of input.items) {
      if (!modelBoms.some((b) => b.partNumberId === item.partNumberId)) {
        throw new AppError('PART_NOT_IN_BOM', 'Part Number tidak ada di BOM model.', 409);
      }
    }
    const before = { ...pr };
    pr.workOrder = input.workOrder.trim();
    pr.qtyPlan = Number(input.qtyPlan);
    pr.needDate = input.needDate;
    pr.items = input.items.map((i) => ({
      id: makeId('pri'),
      prId: pr.id,
      partNumberId: i.partNumberId,
      qtyRequest: Number(i.qtyRequest),
    }));
    appendAudit(db, user, 'UPDATE_PR', 't_pr', pr.id, before, pr);
    return pr;
  });
}

export function submitProductionRequest(user: SessionUser | null, prId: string): ProductionRequest {
  assertPermission(user, 'pr:submit');
  return runInTransaction((db) => {
    const pr = db.productionRequests.find((p) => p.id === prId);
    if (!pr) throw new AppError('NOT_FOUND', 'Production Request tidak ditemukan.', 404);
    assertPrTransition(pr.status, 'SUBMITTED');
    const before = { status: pr.status };
    pr.status = 'SUBMITTED';
    appendAudit(db, user, 'SUBMIT_PR', 't_pr', pr.id, before, { status: pr.status });
    return pr;
  });
}

export function cancelProductionRequest(user: SessionUser | null, prId: string, reason: string): ProductionRequest {
  assertPermission(user, 'pr:write');
  return runInTransaction((db) => {
    if (!reason.trim()) {
      throw new AppError('REASON_REQUIRED', 'Alasan pembatalan PR wajib diisi.', 400);
    }
    const pr = db.productionRequests.find((p) => p.id === prId);
    if (!pr) throw new AppError('NOT_FOUND', 'Production Request tidak ditemukan.', 404);
    assertPrTransition(pr.status, 'CANCELLED');
    const before = { status: pr.status };
    pr.status = 'CANCELLED';
    appendAudit(db, user, 'CANCEL_PR', 't_pr', pr.id, before, { status: 'CANCELLED', reason });
    return pr;
  });
}

// ============================================================================
// KITTING & QR SERVICES (§6)
// ============================================================================
export function listKittings(user: SessionUser | null): KittingHeader[] {
  assertPermission(user, 'kitting:read');
  const db = getDb();
  if (user.roleCode === 'LINE' && user.assignedLineId) {
    const linePrIds = new Set(
      db.productionRequests
        .filter((pr) => pr.lineId === user.assignedLineId)
        .map((pr) => pr.id)
    );
    return db.kittings.filter((k) => linePrIds.has(k.prId));
  }
  return db.kittings;
}

function validateKittingItemsAgainstRules(
  db: MmsDatabaseState,
  pr: ProductionRequest,
  items: Array<{ partNumberId: string; lotNo: string; qtyKitted: number; fromLocationId: string }>,
  excludeKittingId?: string
): void {
  if (items.length === 0) {
    throw new AppError('VALIDATION_ERROR', 'Kitting harus memiliki minimal 1 item.', 400);
  }
  const modelBoms = db.boms.filter((b) => b.modelId === pr.modelId);
  const otherKittings = db.kittings.filter(
    (k) => k.prId === pr.id && k.status !== 'CANCELLED' && k.id !== excludeKittingId
  );

  // Sum per part in current kitting
  const currentByPart = new Map<string, number>();
  for (const d of items) {
    // BR-12: Lot/Batch wajib diisi
    if (!d.lotNo || !d.lotNo.trim()) {
      throw new AppError('LOT_REQUIRED', 'Lot / Batch wajib diisi untuk setiap item kitting (BR-12).', 400);
    }
    if (!Number.isFinite(d.qtyKitted) || d.qtyKitted <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Qty kitting harus lebih besar dari 0.', 400);
    }
    // BR-11: Part number harus sesuai BOM/PR
    const prItem = pr.items.find((x) => x.partNumberId === d.partNumberId);
    const inBom = modelBoms.some((b) => b.partNumberId === d.partNumberId);
    if (!prItem || !inBom) {
      throw new AppError(
        'PART_NOT_IN_BOM',
        'Part Number tidak sesuai dengan item PR atau BOM model (BR-11).',
        409
      );
    }
    currentByPart.set(d.partNumberId, (currentByPart.get(d.partNumberId) ?? 0) + Number(d.qtyKitted));
  }

  // BR-10: Akumulatif seluruh kitting per PR item <= Qty request
  for (const [partId, newSum] of currentByPart.entries()) {
    const prItem = pr.items.find((x) => x.partNumberId === partId)!;
    const alreadyKitted = otherKittings.reduce((acc, k) => {
      const partSum = k.items
        .filter((i) => i.partNumberId === partId)
        .reduce((s, i) => s + i.qtyKitted, 0);
      return acc + partSum;
    }, 0);
    if (alreadyKitted + newSum > prItem.qtyRequest) {
      const part = db.partNumbers.find((p) => p.id === partId);
      throw new AppError(
        'QTY_EXCEEDS_REQUEST',
        `Qty kitting ${part?.partNo ?? partId} (${alreadyKitted + newSum}) melebihi qty request (${prItem.qtyRequest}) (BR-10).`,
        409
      );
    }
  }
}

export function createKitting(
  user: SessionUser | null,
  input: {
    prId: string;
    warehouseId: string;
    items: Array<{
      partNumberId: string;
      lotNo: string;
      qtyKitted: number;
      fromLocationId: string;
    }>;
  }
): KittingHeader {
  assertPermission(user, 'kitting:write');
  return runInTransaction((db) => {
    const pr = db.productionRequests.find((p) => p.id === input.prId);
    if (!pr) throw new AppError('NOT_FOUND', 'Production Request tidak ditemukan.', 404);
    if (pr.status !== 'SUBMITTED' && pr.status !== 'KITTING') {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        `PR harus berstatus SUBMITTED atau KITTING untuk membuat kitting (saat ini: ${pr.status}).`,
        409
      );
    }
    validateKittingItemsAgainstRules(db, pr, input.items);

    db.sequences.kit += 1;
    const now = new Date();
    const kittingId = makeId('kit');
    const kitting: KittingHeader = {
      id: kittingId,
      kittingNo: formatDocNo('KIT', now, db.sequences.kit),
      prId: pr.id,
      warehouseId: input.warehouseId,
      status: 'DRAFT',
      createdBy: user.id,
      createdAt: now.toISOString(),
      items: input.items.map((item) => {
        const part = db.partNumbers.find((p) => p.id === item.partNumberId);
        const mat = db.materials.find((m) => m.id === part?.materialId);
        return {
          id: makeId('kd'),
          kittingId,
          partNumberId: item.partNumberId,
          lotNo: item.lotNo.trim(),
          qtyKitted: Number(item.qtyKitted),
          uom: mat?.uom ?? 'PCS',
          fromLocationId: item.fromLocationId,
        };
      }),
    };
    db.kittings.unshift(kitting);
    appendAudit(db, user, 'CREATE_KITTING', 't_kitting_header', kitting.id, undefined, kitting);
    return kitting;
  });
}

export function updateKittingDraft(
  user: SessionUser | null,
  kittingId: string,
  input: {
    items: Array<{
      partNumberId: string;
      lotNo: string;
      qtyKitted: number;
      fromLocationId: string;
    }>;
  }
): KittingHeader {
  assertPermission(user, 'kitting:write');
  return runInTransaction((db) => {
    const kitting = db.kittings.find((k) => k.id === kittingId);
    if (!kitting) throw new AppError('NOT_FOUND', 'Data Kitting tidak ditemukan.', 404);
    // BR-30: Hanya DRAFT yang boleh diubah
    if (kitting.status !== 'DRAFT') {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        'Hanya kitting berstatus DRAFT yang boleh diubah (BR-30).',
        409
      );
    }
    const pr = db.productionRequests.find((p) => p.id === kitting.prId);
    if (!pr) throw new AppError('NOT_FOUND', 'PR terkait tidak ditemukan.', 404);
    validateKittingItemsAgainstRules(db, pr, input.items, kitting.id);

    const before = { ...kitting };
    kitting.items = input.items.map((item) => {
      const part = db.partNumbers.find((p) => p.id === item.partNumberId);
      const mat = db.materials.find((m) => m.id === part?.materialId);
      return {
        id: makeId('kd'),
        kittingId: kitting.id,
        partNumberId: item.partNumberId,
        lotNo: item.lotNo.trim(),
        qtyKitted: Number(item.qtyKitted),
        uom: mat?.uom ?? 'PCS',
        fromLocationId: item.fromLocationId,
      };
    });
    appendAudit(db, user, 'UPDATE_KITTING', 't_kitting_header', kitting.id, before, kitting);
    return kitting;
  });
}

export function finalizeKitting(user: SessionUser | null, kittingId: string): KittingHeader {
  assertPermission(user, 'kitting:write');
  return runInTransaction((db) => {
    const kitting = db.kittings.find((k) => k.id === kittingId);
    if (!kitting) throw new AppError('NOT_FOUND', 'Data Kitting tidak ditemukan.', 404);
    assertKittingTransition(kitting.status, 'KITTED');

    const pr = db.productionRequests.find((p) => p.id === kitting.prId);
    if (!pr) throw new AppError('NOT_FOUND', 'PR terkait tidak ditemukan.', 404);

    // Re-validate BR-10, BR-11, BR-12
    validateKittingItemsAgainstRules(db, pr, kitting.items, kitting.id);

    const nowIso = new Date().toISOString();
    const stagingArea = db.locations.find((l) => l.code === 'AREA-KIT') ?? db.locations[0];

    // BR-20, BR-21, BR-22: Kurangi stok secara atomik (validasi tersedia = onHand - locked)
    for (const d of kitting.items) {
      const sbl = db.stockByLocation.find(
        (s) =>
          s.partNumberId === d.partNumberId &&
          s.locationId === d.fromLocationId &&
          s.lotNo === d.lotNo
      );
      const available = sbl ? computeAvailableForLot(sbl, db.stockLocks) : 0;
      if (!sbl || available < d.qtyKitted) {
        const part = db.partNumbers.find((p) => p.id === d.partNumberId);
        throw new AppError(
          'INSUFFICIENT_STOCK',
          `Stok tersedia tidak cukup untuk ${part?.partNo ?? d.partNumberId} lot ${d.lotNo} (tersedia: ${available}, butuh: ${d.qtyKitted}).`,
          409
        );
      }
      sbl.qty -= d.qtyKitted;

      db.stockMovements.unshift({
        id: makeId('mov'),
        type: 'KITTING',
        partNumberId: d.partNumberId,
        lotNo: d.lotNo,
        qty: -d.qtyKitted,
        fromLocationId: d.fromLocationId,
        toLocationId: stagingArea.id,
        refType: 'KITTING',
        refId: kitting.id,
        createdBy: user.id,
        createdAt: nowIso,
      });

      evaluateLowStockAlert(db, d.partNumberId);
    }

    const before = { status: kitting.status };
    kitting.status = 'KITTED';
    if (pr.status === 'SUBMITTED') {
      pr.status = 'KITTING';
    }

    appendAudit(db, user, 'FINALIZE_KITTING', 't_kitting_header', kitting.id, before, {
      status: 'KITTED',
    });
    return kitting;
  });
}

export function generateQrForKitting(user: SessionUser | null, kittingId: string): QrLabel {
  assertPermission(user, 'kitting:qr');
  return runInTransaction((db) => {
    const kitting = db.kittings.find((k) => k.id === kittingId);
    if (!kitting) throw new AppError('NOT_FOUND', 'Data Kitting tidak ditemukan.', 404);
    if (kitting.status !== 'KITTED') {
      throw new AppError(
        'KITTING_NOT_READY',
        'QR Code hanya dapat dibuat setelah kitting berstatus KITTED.',
        409
      );
    }

    // BR-13: QR Code hanya untuk 1 kitting; hanya boleh buat baru jika belum ada ACTIVE/USED QR
    const existingNonVoid = db.qrLabels.find(
      (q) => q.kittingId === kittingId && q.status !== 'VOID'
    );
    if (existingNonVoid) {
      throw new AppError(
        'QR_ALREADY_USED',
        `Kitting ini sudah memiliki QR aktif/terpakai (${existingNonVoid.qrCode}) (BR-13).`,
        409
      );
    }

    db.sequences.qr += 1;
    const now = new Date();
    const nowIso = now.toISOString();
    const qrCode = formatQrCode(now, db.sequences.qr);
    const qrLabel: QrLabel = {
      id: makeId('qr'),
      kittingId,
      qrCode,
      printCount: 0,
      status: 'ACTIVE',
      createdAt: nowIso,
    };
    db.qrLabels.unshift(qrLabel);

    // Link QR code to movements created during kitting finalize
    for (const mov of db.stockMovements) {
      if (mov.refType === 'KITTING' && mov.refId === kittingId && !mov.qrCode) {
        mov.qrCode = qrCode;
      }
    }

    // Create or reuse TraceHeader linked to kitting (BR-03, BR-43)
    const stagingArea = db.locations.find((l) => l.code === 'AREA-KIT') ?? db.locations[0];
    let traceHeader = db.traceHeaders.find((th) => {
      const prevQr = db.qrLabels.find((q) => q.id === th.qrLabelId);
      return prevQr?.kittingId === kittingId;
    });

    if (!traceHeader) {
      traceHeader = {
        id: makeId('trh'),
        qrLabelId: qrLabel.id,
        qrCode,
        currentLocationId: stagingArea.id,
        currentStatus: 'KITTED',
        createdAt: nowIso,
      };
      db.traceHeaders.unshift(traceHeader);
      // Record incoming/kitting trace details for each item
      for (const item of kitting.items) {
        const sbl = db.stockByLocation.find(
          (s) =>
            s.partNumberId === item.partNumberId &&
            s.locationId === item.fromLocationId &&
            s.lotNo === item.lotNo
        );
        if (sbl) {
          db.traceDetails.push({
            id: makeId('trd'),
            traceId: traceHeader.id,
            event: 'INCOMING',
            partNumberId: item.partNumberId,
            lotNo: item.lotNo,
            qty: item.qtyKitted,
            locationId: item.fromLocationId,
            userId: user.id,
            eventAt: sbl.receivedAt,
            payload: { source: 'Lot Gudang FIFO' },
          });
        }
        db.traceDetails.push({
          id: makeId('trd'),
          traceId: traceHeader.id,
          event: 'KITTING',
          partNumberId: item.partNumberId,
          lotNo: item.lotNo,
          qty: item.qtyKitted,
          locationId: item.fromLocationId,
          userId: user.id,
          eventAt: nowIso,
          payload: { kittingNo: kitting.kittingNo, qrCode },
        });
      }
    } else {
      // BR-43: Re-link existing trace header to new QR after void
      traceHeader.qrLabelId = qrLabel.id;
      traceHeader.qrCode = qrCode;
      db.traceDetails.push({
        id: makeId('trd'),
        traceId: traceHeader.id,
        event: 'KITTING',
        locationId: stagingArea.id,
        userId: user.id,
        eventAt: nowIso,
        payload: { note: `Regenerate QR baru ${qrCode}`, kittingNo: kitting.kittingNo },
      });
    }

    appendAudit(db, user, 'GENERATE_QR', 't_qr_label', qrLabel.id, undefined, qrLabel);
    return qrLabel;
  });
}

export function printQrLabel(
  user: SessionUser | null,
  kittingId: string,
  reason?: string
): QrLabel {
  assertPermission(user, 'kitting:qr');
  return runInTransaction((db) => {
    const qr = db.qrLabels.find((q) => q.kittingId === kittingId && q.status !== 'VOID');
    if (!qr) throw new AppError('QR_NOT_FOUND', 'QR aktif untuk kitting ini belum dibuat.', 404);
    // BR-42: Reprint > ambang perlu alasan
    if (qr.printCount >= REPRINT_REASON_THRESHOLD && (!reason || !reason.trim())) {
      throw new AppError(
        'REASON_REQUIRED',
        `Reprint QR ke-${qr.printCount + 1} memerlukan alasan cetak ulang (BR-42).`,
        400
      );
    }
    const before = { printCount: qr.printCount };
    qr.printCount += 1;
    qr.printedAt = new Date().toISOString();
    qr.printedBy = user.id;
    appendAudit(db, user, 'PRINT_QR', 't_qr_label', qr.id, before, {
      printCount: qr.printCount,
      reason: reason?.trim() || 'Cetak label',
    });
    return qr;
  });
}

export function voidQrCode(
  user: SessionUser | null,
  qrCode: string,
  reason: string
): QrLabel {
  assertPermission(user, 'kitting:qr');
  return runInTransaction((db) => {
    if (!reason.trim()) {
      throw new AppError('REASON_REQUIRED', 'Alasan void QR wajib diisi (BR-43).', 400);
    }
    const qr = db.qrLabels.find((q) => q.qrCode.toUpperCase() === qrCode.trim().toUpperCase());
    if (!qr) throw new AppError('QR_NOT_FOUND', `QR ${qrCode} tidak ditemukan.`, 404);
    assertQrTransition(qr.status, 'VOID');
    const before = { status: qr.status };
    qr.status = 'VOID';
    qr.voidReason = reason.trim();
    appendAudit(db, user, 'VOID_QR', 't_qr_label', qr.id, before, {
      status: 'VOID',
      voidReason: qr.voidReason,
    });
    return qr;
  });
}

export function lookupQrCode(user: SessionUser | null, qrCode: string) {
  assertPermission(user, 'kitting:read');
  const db = getDb();
  const clean = qrCode.trim().toUpperCase();
  if (!clean) {
    throw new AppError('QR_NOT_FOUND', 'Kode QR tidak boleh kosong.', 400);
  }
  const qr = db.qrLabels.find((q) => q.qrCode.toUpperCase() === clean);
  if (!qr) {
    throw new AppError('QR_NOT_FOUND', `QR Code "${clean}" tidak ditemukan di sistem.`, 404);
  }
  const kitting = db.kittings.find((k) => k.id === qr.kittingId);
  const pr = kitting ? db.productionRequests.find((p) => p.id === kitting.prId) : undefined;
  const issue = db.issues.find((i) => i.kittingId === qr.kittingId);
  const line = pr ? db.locations.find((l) => l.id === pr.lineId) : undefined;
  const model = pr ? db.models.find((m) => m.id === pr.modelId) : undefined;

  return { qr, kitting, pr, issue, line, model };
}

// ============================================================================
// ISSUE, RECEIVE, USAGE & RETURN SERVICES (§7)
// ============================================================================
export function listIssues(user: SessionUser | null): IssueToLine[] {
  assertPermission(user, 'issue:read');
  const db = getDb();
  if (user.roleCode === 'LINE' && user.assignedLineId) {
    return db.issues.filter((i) => i.lineId === user.assignedLineId);
  }
  return db.issues;
}

export function createIssueToLine(
  user: SessionUser | null,
  input: { qrCode: string; lineId: string }
): IssueToLine {
  assertPermission(user, 'issue:create');
  return runInTransaction((db) => {
    const cleanQr = input.qrCode.trim().toUpperCase();
    // BR-14: Material tidak boleh issue tanpa QR Code
    if (!cleanQr) {
      throw new AppError(
        'ISSUE_WITHOUT_QR',
        'Material tidak boleh di-issue tanpa scan QR Code kitting (BR-14).',
        409
      );
    }

    const qr = db.qrLabels.find((q) => q.qrCode.toUpperCase() === cleanQr);
    if (!qr) {
      throw new AppError('QR_NOT_FOUND', `QR Code "${cleanQr}" tidak terdaftar.`, 404);
    }
    // BR-34: QR VOID tidak dapat di-scan untuk transaksi
    if (qr.status === 'VOID') {
      throw new AppError(
        'QR_VOID',
        `QR Code ${qr.qrCode} berstatus VOID (${qr.voidReason ?? 'dibatalkan'}) dan tidak bisa dipakai untuk issue (BR-34).`,
        409
      );
    }
    // BR-33: Setelah issue, QR berstatus USED; tidak bisa dipakai issue lagi
    if (qr.status === 'USED') {
      throw new AppError(
        'QR_ALREADY_USED',
        `QR Code ${qr.qrCode} sudah berstatus USED dan sudah pernah di-issue (BR-33).`,
        409
      );
    }

    const kitting = db.kittings.find((k) => k.id === qr.kittingId);
    if (!kitting || kitting.status !== 'KITTED') {
      throw new AppError(
        'KITTING_NOT_READY',
        'Kitting belum berstatus KITTED sehingga belum siap di-issue (BR-32).',
        409
      );
    }

    const line = db.locations.find((l) => l.id === input.lineId && l.type === 'LINE');
    if (!line) {
      throw new AppError('INVALID_LOCATION_TYPE', 'Tujuan issue harus lokasi bertipe LINE.', 400);
    }

    assertKittingTransition(kitting.status, 'ISSUED');
    assertQrTransition(qr.status, 'USED');

    db.sequences.iss += 1;
    const now = new Date();
    const nowIso = now.toISOString();
    const issue: IssueToLine = {
      id: makeId('iss'),
      issueNo: formatDocNo('ISS', now, db.sequences.iss),
      kittingId: kitting.id,
      qrCode: qr.qrCode,
      lineId: line.id,
      issuedBy: user.id,
      issuedAt: nowIso,
      status: 'ISSUED',
    };
    db.issues.unshift(issue);

    kitting.status = 'ISSUED';
    qr.status = 'USED';

    const pr = db.productionRequests.find((p) => p.id === kitting.prId);
    if (pr && (pr.status === 'KITTING' || pr.status === 'SUBMITTED')) {
      pr.status = 'ISSUED';
    }

    const stagingArea = db.locations.find((l) => l.code === 'AREA-KIT') ?? db.locations[0];
    const trace = db.traceHeaders.find((th) => th.qrLabelId === qr.id);

    for (const item of kitting.items) {
      db.stockMovements.unshift({
        id: makeId('mov'),
        type: 'ISSUE',
        partNumberId: item.partNumberId,
        lotNo: item.lotNo,
        qty: item.qtyKitted,
        fromLocationId: stagingArea.id,
        toLocationId: line.id,
        refType: 'ISSUE',
        refId: issue.id,
        qrCode: qr.qrCode,
        createdBy: user.id,
        createdAt: nowIso,
      });

      if (trace) {
        db.traceDetails.push({
          id: makeId('trd'),
          traceId: trace.id,
          event: 'ISSUE',
          partNumberId: item.partNumberId,
          lotNo: item.lotNo,
          qty: item.qtyKitted,
          locationId: line.id,
          userId: user.id,
          eventAt: nowIso,
          payload: { issueNo: issue.issueNo, lineCode: line.code },
        });
      }
    }

    if (trace) {
      trace.currentLocationId = line.id;
      trace.currentStatus = 'ISSUED';
    }

    appendAudit(db, user, 'ISSUE_TO_LINE', 't_issue_to_line', issue.id, undefined, issue);
    return issue;
  });
}

export function receiveIssueByQr(user: SessionUser | null, qrCode: string): IssueToLine {
  assertPermission(user, 'issue:receive');
  return runInTransaction((db) => {
    const cleanQr = qrCode.trim().toUpperCase();
    if (!cleanQr) {
      throw new AppError('ISSUE_WITHOUT_QR', 'Scan QR Code kitting untuk konfirmasi terima.', 400);
    }
    const qr = db.qrLabels.find((q) => q.qrCode.toUpperCase() === cleanQr);
    if (!qr) throw new AppError('QR_NOT_FOUND', `QR ${cleanQr} tidak ditemukan.`, 404);
    if (qr.status === 'VOID') {
      throw new AppError('QR_VOID', 'QR berstatus VOID tidak dapat diterima di line (BR-34).', 409);
    }
    const issue = db.issues.find((i) => i.kittingId === qr.kittingId);
    if (!issue) {
      throw new AppError(
        'KITTING_NOT_READY',
        'Kitting dengan QR ini belum di-issue oleh Warehouse.',
        409
      );
    }
    assertLineScope(user, issue.lineId);

    if (issue.status === 'RECEIVED') {
      throw new AppError('INVALID_STATUS_TRANSITION', 'Issue sudah dikonfirmasi RECEIVED.', 409);
    }

    const nowIso = new Date().toISOString();
    const before = { status: issue.status };
    issue.status = 'RECEIVED';
    issue.receivedBy = user.id;
    issue.receivedAt = nowIso;

    const line = db.locations.find((l) => l.id === issue.lineId);
    const trace = db.traceHeaders.find((th) => th.qrLabelId === qr.id);
    if (trace) {
      trace.currentStatus = 'RECEIVED';
      db.traceDetails.push({
        id: makeId('trd'),
        traceId: trace.id,
        event: 'LINE',
        locationId: issue.lineId,
        userId: user.id,
        eventAt: nowIso,
        payload: { action: `Diterima di ${line?.code ?? 'Line'}`, issueNo: issue.issueNo },
      });
    }

    appendAudit(db, user, 'RECEIVE_ISSUE', 't_issue_to_line', issue.id, before, {
      status: 'RECEIVED',
      receivedAt: nowIso,
    });
    return issue;
  });
}

function getIssueAccountedQty(
  db: MmsDatabaseState,
  issueId: string,
  partNumberId: string,
  lotNo: string
) {
  const used = db.usages
    .filter((u) => u.issueId === issueId && u.partNumberId === partNumberId && u.lotNo === lotNo)
    .reduce((acc, u) => acc + u.qty, 0);
  const returned = db.returns
    .filter((r) => r.issueId === issueId && r.partNumberId === partNumberId && r.lotNo === lotNo)
    .reduce((acc, r) => acc + r.qty, 0);
  return { used, returned, total: used + returned };
}

function checkAndAutoCloseKitting(db: MmsDatabaseState, issue: IssueToLine): void {
  const kitting = db.kittings.find((k) => k.id === issue.kittingId);
  if (!kitting || kitting.status !== 'ISSUED') return;

  const totalIssued = kitting.items.reduce((acc, d) => acc + d.qtyKitted, 0);
  const totalUsed = db.usages
    .filter((u) => u.issueId === issue.id)
    .reduce((acc, u) => acc + u.qty, 0);
  const totalReturned = db.returns
    .filter((r) => r.issueId === issue.id)
    .reduce((acc, r) => acc + r.qty, 0);

  if (isKittingReadyToClose(totalIssued, totalUsed, totalReturned)) {
    kitting.status = 'CLOSED';
    const pr = db.productionRequests.find((p) => p.id === kitting.prId);
    if (pr) {
      const allPrKittings = db.kittings.filter(
        (k) => k.prId === pr.id && k.status !== 'CANCELLED'
      );
      const allClosed = allPrKittings.every((k) => k.status === 'CLOSED');
      if (allClosed && pr.status === 'ISSUED') {
        pr.status = 'CLOSED';
      }
    }
  }
}

export function listUsages(user: SessionUser | null): UsageRecord[] {
  assertPermission(user, 'usage:read');
  const db = getDb();
  if (user.roleCode === 'LINE' && user.assignedLineId) {
    const allowedIssues = new Set(
      db.issues.filter((i) => i.lineId === user.assignedLineId).map((i) => i.id)
    );
    return db.usages.filter((u) => allowedIssues.has(u.issueId));
  }
  return db.usages;
}

export function recordUsage(
  user: SessionUser | null,
  input: {
    issueId: string;
    partNumberId: string;
    lotNo: string;
    qty: number;
    machineId: string;
  }
): UsageRecord {
  assertPermission(user, 'usage:write');
  return runInTransaction((db) => {
    const issue = db.issues.find((i) => i.id === input.issueId);
    if (!issue) throw new AppError('NOT_FOUND', 'Data issue tidak ditemukan.', 404);
    assertLineScope(user, issue.lineId);

    // BR-50: Usage hanya dari issue berstatus RECEIVED
    if (issue.status !== 'RECEIVED') {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        'Usage hanya dapat dicatat untuk material yang sudah berstatus RECEIVED di line (BR-50).',
        409
      );
    }

    // BR-52: Wajib mencatat mesin pada line yang sama
    const machine = db.machines.find((m) => m.id === input.machineId && m.isActive);
    if (!machine) {
      throw new AppError('VALIDATION_ERROR', 'Mesin produksi wajib dipilih (BR-52).', 400);
    }
    if (machine.lineLocationId !== issue.lineId) {
      throw new AppError(
        'LINE_SCOPE_MISMATCH',
        'Mesin yang dipilih tidak berada di line penerima material.',
        409
      );
    }

    if (!Number.isFinite(input.qty) || input.qty <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Qty pemakaian harus lebih dari 0.', 400);
    }

    const kitting = db.kittings.find((k) => k.id === issue.kittingId);
    const kittingItem = kitting?.items.find(
      (d) => d.partNumberId === input.partNumberId && d.lotNo === input.lotNo
    );
    if (!kittingItem) {
      throw new AppError(
        'PART_NOT_IN_BOM',
        'Part dan lot tersebut tidak termasuk dalam kitting ini.',
        409
      );
    }

    // BR-51: Σ usage + Σ return <= qty yang di-issue
    const accounted = getIssueAccountedQty(db, issue.id, input.partNumberId, input.lotNo);
    if (accounted.total + Number(input.qty) > kittingItem.qtyKitted) {
      throw new AppError(
        'QTY_EXCEEDS_REQUEST',
        `Total usage + return (${accounted.total + Number(input.qty)}) melebihi qty issue (${kittingItem.qtyKitted}) (BR-51).`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const usage: UsageRecord = {
      id: makeId('usg'),
      issueId: issue.id,
      partNumberId: input.partNumberId,
      lotNo: input.lotNo,
      qty: Number(input.qty),
      machineId: machine.id,
      usedAt: nowIso,
      createdBy: user.id,
    };
    db.usages.unshift(usage);

    db.stockMovements.unshift({
      id: makeId('mov'),
      type: 'USAGE',
      partNumberId: input.partNumberId,
      lotNo: input.lotNo,
      qty: Number(input.qty),
      fromLocationId: issue.lineId,
      refType: 'USAGE',
      refId: usage.id,
      qrCode: issue.qrCode,
      createdBy: user.id,
      createdAt: nowIso,
    });

    const trace = db.traceHeaders.find((th) => th.qrCode === issue.qrCode);
    if (trace) {
      db.traceDetails.push({
        id: makeId('trd'),
        traceId: trace.id,
        event: 'MACHINE',
        partNumberId: input.partNumberId,
        lotNo: input.lotNo,
        qty: Number(input.qty),
        locationId: issue.lineId,
        machineId: machine.id,
        userId: user.id,
        eventAt: nowIso,
        payload: { machineCode: machine.code, machineName: machine.name },
      });
    }

    checkAndAutoCloseKitting(db, issue);
    appendAudit(db, user, 'RECORD_USAGE', 't_usage', usage.id, undefined, usage);
    return usage;
  });
}

export function listReturns(user: SessionUser | null): ReturnRecord[] {
  assertPermission(user, 'return:read');
  const db = getDb();
  if (user.roleCode === 'LINE' && user.assignedLineId) {
    const allowedIssues = new Set(
      db.issues.filter((i) => i.lineId === user.assignedLineId).map((i) => i.id)
    );
    return db.returns.filter((r) => allowedIssues.has(r.issueId));
  }
  return db.returns;
}

export function recordReturn(
  user: SessionUser | null,
  input: {
    qrCode: string;
    partNumberId: string;
    lotNo: string;
    qty: number;
    toLocationId: string;
    reason: string;
  }
): ReturnRecord {
  assertPermission(user, 'return:write');
  return runInTransaction((db) => {
    // BR-53: Return wajib scan QR kitting asal dan alasan
    const cleanQr = input.qrCode.trim().toUpperCase();
    if (!cleanQr) {
      throw new AppError('ISSUE_WITHOUT_QR', 'Scan QR kitting asal wajib untuk return (BR-53).', 400);
    }
    if (!input.reason.trim()) {
      throw new AppError('REASON_REQUIRED', 'Alasan return material wajib diisi (BR-53).', 400);
    }
    const qr = db.qrLabels.find((q) => q.qrCode.toUpperCase() === cleanQr);
    if (!qr) throw new AppError('QR_NOT_FOUND', `QR ${cleanQr} tidak ditemukan.`, 404);
    if (qr.status === 'VOID') {
      throw new AppError('QR_VOID', 'QR berstatus VOID tidak dapat dipakai untuk return (BR-34).', 409);
    }

    const issue = db.issues.find((i) => i.kittingId === qr.kittingId);
    if (!issue) {
      throw new AppError('KITTING_NOT_READY', 'Material QR ini belum pernah di-issue.', 409);
    }
    assertLineScope(user, issue.lineId);

    if (issue.status !== 'RECEIVED') {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        'Return hanya bisa dilakukan setelah material diterima (RECEIVED) di line.',
        409
      );
    }

    // BR-23: Return menambah stok ke lokasi tujuan bertipe WAREHOUSE
    const toLoc = db.locations.find((l) => l.id === input.toLocationId && l.isActive);
    if (!toLoc || toLoc.type !== 'WAREHOUSE') {
      throw new AppError(
        'INVALID_LOCATION_TYPE',
        'Lokasi tujuan return harus bertipe WAREHOUSE (BR-23).',
        400
      );
    }

    if (!Number.isFinite(input.qty) || input.qty <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Qty return harus lebih dari 0.', 400);
    }

    const kitting = db.kittings.find((k) => k.id === issue.kittingId);
    const kittingItem = kitting?.items.find(
      (d) => d.partNumberId === input.partNumberId && d.lotNo === input.lotNo
    );
    if (!kittingItem) {
      throw new AppError(
        'PART_NOT_IN_BOM',
        'Part dan lot tersebut tidak berasal dari QR kitting ini.',
        409
      );
    }

    // BR-51
    const accounted = getIssueAccountedQty(db, issue.id, input.partNumberId, input.lotNo);
    if (accounted.total + Number(input.qty) > kittingItem.qtyKitted) {
      throw new AppError(
        'QTY_EXCEEDS_REQUEST',
        `Total usage + return (${accounted.total + Number(input.qty)}) melebihi qty issue (${kittingItem.qtyKitted}) (BR-51).`,
        409
      );
    }

    const nowIso = new Date().toISOString();
    const ret: ReturnRecord = {
      id: makeId('ret'),
      issueId: issue.id,
      partNumberId: input.partNumberId,
      lotNo: input.lotNo,
      qty: Number(input.qty),
      toLocationId: toLoc.id,
      reason: input.reason.trim(),
      returnedAt: nowIso,
      createdBy: user.id,
    };
    db.returns.unshift(ret);

    // Tambah stok gudang (BR-23)
    const existingSbl = db.stockByLocation.find(
      (s) =>
        s.partNumberId === input.partNumberId &&
        s.locationId === toLoc.id &&
        s.lotNo === input.lotNo
    );
    if (existingSbl) {
      existingSbl.qty += Number(input.qty);
    } else {
      db.stockByLocation.push({
        id: makeId('sbl'),
        partNumberId: input.partNumberId,
        locationId: toLoc.id,
        lotNo: input.lotNo,
        qty: Number(input.qty),
        receivedAt: nowIso,
      });
    }

    db.stockMovements.unshift({
      id: makeId('mov'),
      type: 'RETURN',
      partNumberId: input.partNumberId,
      lotNo: input.lotNo,
      qty: Number(input.qty),
      fromLocationId: issue.lineId,
      toLocationId: toLoc.id,
      refType: 'RETURN',
      refId: ret.id,
      qrCode: issue.qrCode,
      createdBy: user.id,
      createdAt: nowIso,
    });

    const trace = db.traceHeaders.find((th) => th.qrCode === issue.qrCode);
    if (trace) {
      db.traceDetails.push({
        id: makeId('trd'),
        traceId: trace.id,
        event: 'RETURN',
        partNumberId: input.partNumberId,
        lotNo: input.lotNo,
        qty: Number(input.qty),
        locationId: toLoc.id,
        userId: user.id,
        eventAt: nowIso,
        payload: { reason: ret.reason, toLocation: toLoc.code },
      });
    }

    evaluateLowStockAlert(db, input.partNumberId);
    checkAndAutoCloseKitting(db, issue);
    appendAudit(db, user, 'RECORD_RETURN', 't_return', ret.id, undefined, ret);
    return ret;
  });
}

// ============================================================================
// TRACEABILITY SERVICES (§8)
// ============================================================================
export interface TraceTimelineResult {
  query: string;
  mode: 'QR' | 'LOT' | 'PART' | 'SERIAL';
  qrLabel?: QrLabel;
  kitting?: KittingHeader;
  pr?: ProductionRequest;
  issue?: IssueToLine;
  events: Array<
    TraceDetail & {
      partNo?: string;
      locationCode?: string;
      locationName?: string;
      machineCode?: string;
      machineName?: string;
      userName?: string;
      qrCode?: string;
    }
  >;
}

function hydrateTraceEvents(db: MmsDatabaseState, details: TraceDetail[]): TraceTimelineResult['events'] {
  return [...details]
    .sort((a, b) => new Date(a.eventAt).getTime() - new Date(b.eventAt).getTime())
    .map((d) => {
      const part = d.partNumberId ? db.partNumbers.find((p) => p.id === d.partNumberId) : undefined;
      const loc = d.locationId ? db.locations.find((l) => l.id === d.locationId) : undefined;
      const machine = d.machineId ? db.machines.find((m) => m.id === d.machineId) : undefined;
      const actor = d.userId ? db.users.find((u) => u.id === d.userId) : undefined;
      const header = db.traceHeaders.find((th) => th.id === d.traceId);
      return {
        ...d,
        partNo: part?.partNo,
        locationCode: loc?.code,
        locationName: loc?.name,
        machineCode: machine?.code,
        machineName: machine?.name,
        userName: actor?.fullName ?? 'Sistem',
        qrCode: header?.qrCode,
      };
    });
}

export function traceByQr(user: SessionUser | null, code: string): TraceTimelineResult {
  assertPermission(user, 'traceability:read');
  const db = getDb();
  const clean = code.trim().toUpperCase();
  const qr = db.qrLabels.find((q) => q.qrCode.toUpperCase() === clean);
  if (!qr) throw new AppError('QR_NOT_FOUND', `QR Code "${clean}" tidak ditemukan.`, 404);
  const kitting = db.kittings.find((k) => k.id === qr.kittingId);
  const pr = kitting ? db.productionRequests.find((p) => p.id === kitting.prId) : undefined;
  const issue = db.issues.find((i) => i.kittingId === qr.kittingId);
  if (issue) assertLineScope(user, issue.lineId);

  const header = db.traceHeaders.find((th) => th.qrLabelId === qr.id || th.qrCode === qr.qrCode);
  const details = header ? db.traceDetails.filter((d) => d.traceId === header.id) : [];

  return {
    query: qr.qrCode,
    mode: 'QR',
    qrLabel: qr,
    kitting,
    pr,
    issue,
    events: hydrateTraceEvents(db, details),
  };
}

export function traceByLot(user: SessionUser | null, lotNo: string): TraceTimelineResult {
  assertPermission(user, 'traceability:read');
  const db = getDb();
  const clean = lotNo.trim().toLowerCase();
  const matching = db.traceDetails.filter(
    (d) => d.lotNo && d.lotNo.toLowerCase().includes(clean)
  );
  if (matching.length === 0) {
    // Fall back to stockMovements if no trace detail yet
    const movs = db.stockMovements.filter(
      (m) => m.lotNo && m.lotNo.toLowerCase().includes(clean)
    );
    if (movs.length === 0) {
      throw new AppError('NOT_FOUND', `Riwayat untuk Lot "${lotNo}" tidak ditemukan.`, 404);
    }
    const synthetic: TraceDetail[] = movs.map((m) => ({
      id: m.id,
      traceId: m.qrCode ?? m.id,
      event: m.type === 'INCOMING' ? 'INCOMING' : m.type === 'KITTING' ? 'KITTING' : m.type === 'ISSUE' ? 'ISSUE' : m.type === 'RETURN' ? 'RETURN' : 'STOCK',
      partNumberId: m.partNumberId,
      lotNo: m.lotNo,
      qty: Math.abs(m.qty),
      locationId: m.toLocationId ?? m.fromLocationId,
      userId: m.createdBy,
      eventAt: m.createdAt,
      payload: { refType: m.refType, qrCode: m.qrCode },
    }));
    return { query: lotNo, mode: 'LOT', events: hydrateTraceEvents(db, synthetic) };
  }
  return { query: lotNo, mode: 'LOT', events: hydrateTraceEvents(db, matching) };
}

export function traceByPart(user: SessionUser | null, partQuery: string): TraceTimelineResult {
  assertPermission(user, 'traceability:read');
  const db = getDb();
  const clean = partQuery.trim().toLowerCase();
  const part = db.partNumbers.find(
    (p) => p.id === partQuery || p.partNo.toLowerCase().includes(clean)
  );
  if (!part) {
    throw new AppError('NOT_FOUND', `Part "${partQuery}" tidak ditemukan.`, 404);
  }
  const movs = db.stockMovements.filter((m) => m.partNumberId === part.id);
  const synthetic: TraceDetail[] = movs.map((m) => ({
    id: m.id,
    traceId: m.qrCode ?? m.id,
    event:
      m.type === 'INCOMING'
        ? 'INCOMING'
        : m.type === 'KITTING'
        ? 'KITTING'
        : m.type === 'ISSUE'
        ? 'ISSUE'
        : m.type === 'USAGE'
        ? 'USAGE'
        : m.type === 'RETURN'
        ? 'RETURN'
        : 'STOCK',
    partNumberId: m.partNumberId,
    lotNo: m.lotNo,
    qty: Math.abs(m.qty),
    locationId: m.toLocationId ?? m.fromLocationId,
    userId: m.createdBy,
    eventAt: m.createdAt,
    payload: { refType: m.refType, qrCode: m.qrCode },
  }));
  return { query: part.partNo, mode: 'PART', events: hydrateTraceEvents(db, synthetic) };
}

export function traceBySerial(user: SessionUser | null, serialNo: string): TraceTimelineResult {
  assertPermission(user, 'traceability:read');
  const db = getDb();
  const clean = serialNo.trim().toLowerCase();
  const serial = db.stockSerials.find((s) => s.serialNo.toLowerCase().includes(clean));
  if (!serial) {
    throw new AppError('NOT_FOUND', `Serial "${serialNo}" tidak ditemukan.`, 404);
  }
  const inc = db.incoming.filter((i) =>
    i.serialNos?.some((sn) => sn.toLowerCase() === serial.serialNo.toLowerCase())
  );
  const synthetic: TraceDetail[] = [
    ...inc.map((i) => ({
      id: i.id,
      traceId: serial.id,
      event: 'INCOMING' as const,
      partNumberId: i.partNumberId,
      lotNo: i.lotNo,
      qty: i.qty,
      locationId: i.locationId,
      userId: i.createdBy,
      eventAt: i.receivedAt,
      payload: { serialNo: serial.serialNo, docNo: i.docNo },
    })),
    {
      id: `ser-now-${serial.id}`,
      traceId: serial.id,
      event: serial.status === 'USED' ? 'MACHINE' : 'STOCK',
      partNumberId: serial.partNumberId,
      locationId: serial.locationId,
      eventAt: new Date().toISOString(),
      payload: { serialNo: serial.serialNo, status: serial.status },
    },
  ];
  return { query: serial.serialNo, mode: 'SERIAL', events: hydrateTraceEvents(db, synthetic) };
}

// ============================================================================
// ADMIN, ALERTS, NOTIFICATIONS & AUDIT (§11)
// ============================================================================
export function listUsers(user: SessionUser | null): User[] {
  assertPermission(user, 'admin:users');
  return getDb().users;
}

export function upsertUser(
  user: SessionUser | null,
  input: {
    id?: string;
    username: string;
    fullName: string;
    email: string;
    roleCode: RoleCode;
    assignedLineId?: string | null;
    isActive?: boolean;
  }
): User {
  assertPermission(user, 'admin:users');
  return runInTransaction((db) => {
    if (!input.username.trim() || !input.fullName.trim()) {
      throw new AppError('VALIDATION_ERROR', 'Username dan nama lengkap wajib diisi.', 400);
    }
    const role = db.roles.find((r) => r.code === input.roleCode);
    if (!role) throw new AppError('NOT_FOUND', 'Role tidak ditemukan.', 404);

    if (input.id) {
      const idx = db.users.findIndex((u) => u.id === input.id);
      if (idx === -1) throw new AppError('NOT_FOUND', 'User tidak ditemukan.', 404);
      const before = db.users[idx];
      const updated: User = {
        ...before,
        username: input.username.trim(),
        fullName: input.fullName.trim(),
        email: input.email.trim(),
        roleId: role.id,
        roleCode: role.code,
        assignedLineId: input.roleCode === 'LINE' ? input.assignedLineId ?? null : null,
        isActive: input.isActive ?? before.isActive,
      };
      db.users[idx] = updated;
      appendAudit(db, user, 'UPDATE_USER', 'm_user', updated.id, before, updated);
      return updated;
    }

    const dup = db.users.find(
      (u) => u.username.toLowerCase() === input.username.trim().toLowerCase()
    );
    if (dup) {
      throw new AppError('CONFLICT', `Username ${input.username} sudah terdaftar.`, 409);
    }

    const created: User = {
      id: makeId('usr'),
      username: input.username.trim(),
      fullName: input.fullName.trim(),
      email: input.email.trim(),
      roleId: role.id,
      roleCode: role.code,
      assignedLineId: input.roleCode === 'LINE' ? input.assignedLineId ?? null : null,
      isActive: input.isActive ?? true,
      createdAt: new Date().toISOString(),
    };
    db.users.unshift(created);
    appendAudit(db, user, 'CREATE_USER', 'm_user', created.id, undefined, created);
    return created;
  });
}

export function listRoles(user: SessionUser | null) {
  assertPermission(user, 'admin:users');
  return getDb().roles;
}

export function listAuditTrails(user: SessionUser | null): AuditTrail[] {
  assertPermission(user, 'admin:audit');
  return getDb().auditTrails;
}

export function listAlerts(user: SessionUser | null): AlertRecord[] {
  assertPermission(user, 'alerts:read');
  return getDb().alerts;
}

export function resolveAlert(user: SessionUser | null, alertId: string): AlertRecord {
  assertPermission(user, 'alerts:resolve');
  return runInTransaction((db) => {
    const alert = db.alerts.find((a) => a.id === alertId);
    if (!alert) throw new AppError('NOT_FOUND', 'Alert tidak ditemukan.', 404);
    const before = { isResolved: alert.isResolved };
    alert.isResolved = true;
    appendAudit(db, user, 'RESOLVE_ALERT', 't_alert', alert.id, before, { isResolved: true });
    return alert;
  });
}

export function listNotifications(user: SessionUser | null): NotificationRecord[] {
  if (!user) throw new AppError('UNAUTHORIZED', 'Sesi login diperlukan.', 401);
  return getDb().notifications.filter((n) => n.userId === user.id);
}

export function markNotificationRead(user: SessionUser | null, notifId: string): NotificationRecord {
  if (!user) throw new AppError('UNAUTHORIZED', 'Sesi login diperlukan.', 401);
  return runInTransaction((db) => {
    const n = db.notifications.find((item) => item.id === notifId && item.userId === user.id);
    if (!n) throw new AppError('NOT_FOUND', 'Notifikasi tidak ditemukan.', 404);
    n.isRead = true;
    return n;
  });
}

export function listAllQrLabels(user: SessionUser | null): QrLabel[] {
  assertPermission(user, 'kitting:read');
  return getDb().qrLabels;
}

export function listStockSerials(user: SessionUser | null) {
  assertPermission(user, 'stock:read');
  return getDb().stockSerials;
}
