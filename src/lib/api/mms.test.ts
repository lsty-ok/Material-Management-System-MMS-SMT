import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from './errors';
import { formatQrCode, sortLotsFifo } from './rules';
import * as services from './services';
import { resetDb } from './store';

function asUser(username: string) {
  return services.login(username, 'demo').user;
}

test('BR-40: formatQrCode menghasilkan format KIT-YYYYMMDD-NNNN', () => {
  const code = formatQrCode(new Date('2026-12-01T05:00:00.000Z'), 7);
  assert.equal(code, 'KIT-20261201-0007');
});

test('BR-10, BR-11, BR-12: Validasi kitting (qty <= request, part in BOM, lot wajib)', () => {
  resetDb();
  const ppic = asUser('ppic');
  const wh = asUser('warehouse');

  const pr = services.createProductionRequest(ppic, {
    modelId: 'mod-ctrl-x1',
    lineId: 'loc-smt-01',
    workOrder: 'WO-TEST-01',
    qtyPlan: 50,
    needDate: '2026-12-10',
    items: [{ partNumberId: 'pn-001', qtyRequest: 600 }],
  });
  services.submitProductionRequest(ppic, pr.id);

  // BR-12: Lot kosong ditolak
  assert.throws(
    () =>
      services.createKitting(wh, {
        prId: pr.id,
        warehouseId: 'loc-wh-a1',
        items: [{ partNumberId: 'pn-001', lotNo: ' ', qtyKitted: 100, fromLocationId: 'loc-wh-a1' }],
      }),
    (err: unknown) => err instanceof AppError && err.code === 'LOT_REQUIRED'
  );

  // BR-11: Part tidak ada di BOM/PR ditolak
  assert.throws(
    () =>
      services.createKitting(wh, {
        prId: pr.id,
        warehouseId: 'loc-wh-a1',
        items: [{ partNumberId: 'pn-014', lotNo: 'LOT-TI2611-B1', qtyKitted: 10, fromLocationId: 'loc-wh-msd' }],
      }),
    (err: unknown) => err instanceof AppError && err.code === 'PART_NOT_IN_BOM'
  );

  // BR-10: Qty melebihi request ditolak (termasuk akumulasi partial kitting)
  const kit1 = services.createKitting(wh, {
    prId: pr.id,
    warehouseId: 'loc-wh-a1',
    items: [{ partNumberId: 'pn-001', lotNo: 'LOT-Y2610-A', qtyKitted: 400, fromLocationId: 'loc-wh-a1' }],
  });
  services.finalizeKitting(wh, kit1.id);

  assert.throws(
    () =>
      services.createKitting(wh, {
        prId: pr.id,
        warehouseId: 'loc-wh-a1',
        items: [{ partNumberId: 'pn-001', lotNo: 'LOT-Y2610-A', qtyKitted: 250, fromLocationId: 'loc-wh-a1' }],
      }),
    (err: unknown) => err instanceof AppError && err.code === 'QTY_EXCEEDS_REQUEST'
  );
});

test('BR-20, BR-21, BR-22: Finalize kitting menghormati locked stock dan mengurangi stok atomik', () => {
  resetDb();
  const ppic = asUser('ppic');
  const wh = asUser('warehouse');

  // pn-001 at loc-wh-a1 lot LOT-Y2610-A has 15000 on hand, 1000 locked => 14000 available
  const pr = services.createProductionRequest(ppic, {
    modelId: 'mod-ctrl-x1',
    lineId: 'loc-smt-01',
    workOrder: 'WO-LOCK-01',
    qtyPlan: 1200,
    needDate: '2026-12-10',
    items: [{ partNumberId: 'pn-001', qtyRequest: 14500 }],
  });
  services.submitProductionRequest(ppic, pr.id);

  const kit = services.createKitting(wh, {
    prId: pr.id,
    warehouseId: 'loc-wh-a1',
    items: [{ partNumberId: 'pn-001', lotNo: 'LOT-Y2610-A', qtyKitted: 14500, fromLocationId: 'loc-wh-a1' }],
  });

  // Harus ditolak karena 14500 > available (14000)
  assert.throws(
    () => services.finalizeKitting(wh, kit.id),
    (err: unknown) => err instanceof AppError && err.code === 'INSUFFICIENT_STOCK'
  );
});

test('BR-13, BR-14, BR-32, BR-33, BR-34, BR-42, BR-43: Alur QR unik, reprint reason, void & issue guard', () => {
  resetDb();
  const wh = asUser('warehouse');
  const ppic = asUser('ppic');

  // BR-14: Issue tanpa QR ditolak
  assert.throws(
    () => services.createIssueToLine(wh, { qrCode: '', lineId: 'loc-smt-01' }),
    (err: unknown) => err instanceof AppError && err.code === 'ISSUE_WITHOUT_QR'
  );

  // BR-33: QR yang sudah USED (kit-001 / KIT-20261129-0001) ditolak saat issue lagi
  assert.throws(
    () => services.createIssueToLine(wh, { qrCode: 'KIT-20261129-0001', lineId: 'loc-smt-01' }),
    (err: unknown) => err instanceof AppError && err.code === 'QR_ALREADY_USED'
  );

  // Buat PR & Kitting baru -> Finalize -> Generate QR -> Reprint -> Void -> Regenerate -> Issue
  const pr = services.createProductionRequest(ppic, {
    modelId: 'mod-ctrl-x1',
    lineId: 'loc-smt-02',
    workOrder: 'WO-QR-01',
    qtyPlan: 10,
    needDate: '2026-12-10',
    items: [{ partNumberId: 'pn-001', qtyRequest: 120 }],
  });
  services.submitProductionRequest(ppic, pr.id);
  const kit = services.createKitting(wh, {
    prId: pr.id,
    warehouseId: 'loc-wh-a1',
    items: [{ partNumberId: 'pn-001', lotNo: 'LOT-Y2610-A', qtyKitted: 120, fromLocationId: 'loc-wh-a1' }],
  });
  services.finalizeKitting(wh, kit.id);

  const qr1 = services.generateQrForKitting(wh, kit.id);
  // BR-13: Tidak bisa generate QR kedua saat QR pertama ACTIVE
  assert.throws(
    () => services.generateQrForKitting(wh, kit.id),
    (err: unknown) => err instanceof AppError && err.code === 'QR_ALREADY_USED'
  );

  // BR-42: Print ke-1 dan ke-2 bebas alasan, ke-3 wajib alasan
  services.printQrLabel(wh, kit.id);
  services.printQrLabel(wh, kit.id);
  assert.throws(
    () => services.printQrLabel(wh, kit.id),
    (err: unknown) => err instanceof AppError && err.code === 'REASON_REQUIRED'
  );
  const printed3 = services.printQrLabel(wh, kit.id, 'Label tergores');
  assert.equal(printed3.printCount, 3);

  // BR-43 & BR-34: Void QR lalu coba issue pakai QR void -> ditolak QR_VOID
  services.voidQrCode(wh, qr1.qrCode, 'Label sobek saat staging');
  assert.throws(
    () => services.createIssueToLine(wh, { qrCode: qr1.qrCode, lineId: 'loc-smt-02' }),
    (err: unknown) => err instanceof AppError && err.code === 'QR_VOID'
  );

  // Regenerate QR baru untuk kitting yang sama dan issue
  const qr2 = services.generateQrForKitting(wh, kit.id);
  assert.notEqual(qr2.qrCode, qr1.qrCode);
  const issue = services.createIssueToLine(wh, { qrCode: qr2.qrCode, lineId: 'loc-smt-02' });
  assert.equal(issue.status, 'ISSUED');
});

test('BR-23, BR-35, BR-50..53, BR-71: Line receive, scope line, usage, return ke warehouse, dan auto-CLOSE', () => {
  resetDb();
  const line1 = asUser('line1'); // assigned to loc-smt-01
  const line2 = asUser('line2'); // assigned to loc-smt-02
  const wh = asUser('warehouse');

  // Seed kit-002 (QR: KIT-20261130-0002) di PR pr-002 untuk loc-smt-02
  const issue = services.createIssueToLine(wh, {
    qrCode: 'KIT-20261130-0002',
    lineId: 'loc-smt-02',
  });

  // BR-50: Usage sebelum RECEIVED ditolak
  assert.throws(
    () =>
      services.recordUsage(line2, {
        issueId: issue.id,
        partNumberId: 'pn-001',
        lotNo: 'LOT-Y2610-A',
        qty: 100,
        machineId: 'mch-2a',
      }),
    (err: unknown) => err instanceof AppError && err.code === 'INVALID_STATUS_TRANSITION'
  );

  // BR-71: Line 1 mencoba terima material milik Line 2 -> ditolak LINE_SCOPE_MISMATCH
  assert.throws(
    () => services.receiveIssueByQr(line1, 'KIT-20261130-0002'),
    (err: unknown) => err instanceof AppError && err.code === 'LINE_SCOPE_MISMATCH'
  );

  // Line 2 konfirmasi terima
  const received = services.receiveIssueByQr(line2, 'KIT-20261130-0002');
  assert.equal(received.status, 'RECEIVED');

  // Usage seluruh item kecuali pn-001 disisakan 200 untuk return
  services.recordUsage(line2, {
    issueId: issue.id,
    partNumberId: 'pn-001',
    lotNo: 'LOT-Y2610-A',
    qty: 600,
    machineId: 'mch-2a',
  });
  services.recordUsage(line2, {
    issueId: issue.id,
    partNumberId: 'pn-014',
    lotNo: 'LOT-TI2611-B1',
    qty: 400,
    machineId: 'mch-2a',
  });
  services.recordUsage(line2, {
    issueId: issue.id,
    partNumberId: 'pn-025',
    lotNo: 'LOT-M2611-L1',
    qty: 400,
    machineId: 'mch-2b',
  });

  // BR-51: Usage melebihi sisa (200) ditolak
  assert.throws(
    () =>
      services.recordUsage(line2, {
        issueId: issue.id,
        partNumberId: 'pn-001',
        lotNo: 'LOT-Y2610-A',
        qty: 250,
        machineId: 'mch-2a',
      }),
    (err: unknown) => err instanceof AppError && err.code === 'QTY_EXCEEDS_REQUEST'
  );

  // BR-23: Return ke lokasi LINE ditolak
  assert.throws(
    () =>
      services.recordReturn(line2, {
        qrCode: 'KIT-20261130-0002',
        partNumberId: 'pn-001',
        lotNo: 'LOT-Y2610-A',
        qty: 200,
        toLocationId: 'loc-smt-02',
        reason: 'Sisa produksi',
      }),
    (err: unknown) => err instanceof AppError && err.code === 'INVALID_LOCATION_TYPE'
  );

  // Return valid ke WAREHOUSE
  services.recordReturn(line2, {
    qrCode: 'KIT-20261130-0002',
    partNumberId: 'pn-001',
    lotNo: 'LOT-Y2610-A',
    qty: 200,
    toLocationId: 'loc-wh-a1',
    reason: 'Sisa reel produksi WO selesai',
  });

  // BR-35: Total usage + return == issued -> Kitting otomatis CLOSED!
  const kittings = services.listKittings(wh);
  const closedKit = kittings.find((k) => k.id === 'kit-002');
  assert.equal(closedKit?.status, 'CLOSED');

  // Traceability timeline lengkap dari KITTING sampai RETURN
  const trace = services.traceByQr(asUser('management'), 'KIT-20261130-0002');
  assert.ok(trace.events.some((e) => e.event === 'KITTING'));
  assert.ok(trace.events.some((e) => e.event === 'ISSUE'));
  assert.ok(trace.events.some((e) => e.event === 'LINE'));
  assert.ok(trace.events.some((e) => e.event === 'MACHINE'));
  assert.ok(trace.events.some((e) => e.event === 'RETURN'));
});

test('BR-24, BR-25, BR-70, BR-80: Adjustment approval, FIFO sorting, RBAC & Audit Trail', () => {
  resetDb();
  const wh = asUser('warehouse');
  const admin = asUser('admin');
  const mgmt = asUser('management');

  // BR-25: FIFO lot tertua berada di indeks 0
  const sorted = sortLotsFifo([
    { id: '2', partNumberId: 'pn-001', locationId: 'loc-wh-a1', lotNo: 'NEW', qty: 100, receivedAt: '2026-11-20T00:00:00Z' },
    { id: '1', partNumberId: 'pn-001', locationId: 'loc-wh-a1', lotNo: 'OLD', qty: 100, receivedAt: '2026-10-01T00:00:00Z' },
  ]);
  assert.equal(sorted[0].lotNo, 'OLD');

  // BR-24: Adjustment besar oleh non-Admin ditolak
  assert.throws(
    () =>
      services.adjustStock(wh, {
        partNumberId: 'pn-001',
        locationId: 'loc-wh-a1',
        lotNo: 'LOT-Y2610-A',
        qtyDiff: -600,
        reason: 'Stock opname',
      }),
    (err: unknown) => err instanceof AppError && err.code === 'FORBIDDEN'
  );

  // Admin boleh adjustment besar
  services.adjustStock(admin, {
    partNumberId: 'pn-001',
    locationId: 'loc-wh-a1',
    lotNo: 'LOT-Y2610-A',
    qtyDiff: -600,
    reason: 'Stock opname selisih disetujui Admin',
  });

  // BR-70 & BR-72: Management hanya viewer (tidak bisa create PR)
  assert.throws(
    () =>
      services.createProductionRequest(mgmt, {
        modelId: 'mod-ctrl-x1',
        lineId: 'loc-smt-01',
        workOrder: 'WO-MGMT',
        qtyPlan: 10,
        needDate: '2026-12-10',
        items: [{ partNumberId: 'pn-001', qtyRequest: 10 }],
      }),
    (err: unknown) => err instanceof AppError && err.code === 'FORBIDDEN'
  );

  // BR-80: Audit trail tercatat otomatis
  const audits = services.listAuditTrails(mgmt);
  assert.ok(audits.some((a) => a.action === 'STOCK_ADJUSTMENT'));
});
