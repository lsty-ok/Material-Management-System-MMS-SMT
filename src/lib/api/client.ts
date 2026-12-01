import { ApiResponse, SessionUser } from '../../types/mms';
import { AppError } from './errors';
import * as services from './services';

/**
 * Kontrak klien API yang mengikuti endpoint API.md (/api/v1/*).
 * Saat ini memanggil implementasi in-memory store di services.ts.
 * Untuk migrasi ke backend Express + PostgreSQL asli, ganti isi fungsi
 * di bawah ini dengan pemanggilan `fetch('/api/v1/...', { headers: { Authorization: Bearer ... } })`.
 */

let currentSessionUserId: string | null = null;

const SESSION_STORAGE_KEY = 'mms_smt_session_user_id';

function loadStoredUserId(): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  return null;
}

currentSessionUserId = loadStoredUserId();

export function setStoredSessionUserId(userId: string | null): void {
  currentSessionUserId = userId;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (userId) {
        window.localStorage.setItem(SESSION_STORAGE_KEY, userId);
      } else {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    }
  } catch {
    // ignore
  }
}

export function getActiveSessionUser(): SessionUser | null {
  if (!currentSessionUserId) return null;
  try {
    return services.getMe(currentSessionUserId);
  } catch {
    setStoredSessionUserId(null);
    return null;
  }
}

async function wrap<T>(fn: () => T): Promise<T> {
  try {
    const data = fn();
    return data;
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(
      'VALIDATION_ERROR',
      err instanceof Error ? err.message : 'Terjadi kesalahan pada server.',
      500
    );
  }
}

export function toApiEnvelope<T>(fn: () => T): ApiResponse<T> {
  try {
    return { success: true, data: fn() };
  } catch (err) {
    if (err instanceof AppError) {
      return {
        success: false,
        error: { code: err.code, message: err.message, details: err.details },
      };
    }
    return {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: err instanceof Error ? err.message : 'Unknown error',
      },
    };
  }
}

export const apiClient = {
  auth: {
    login: (username: string, password: string) =>
      wrap(() => {
        const res = services.login(username, password);
        setStoredSessionUserId(res.user.id);
        return res;
      }),
    logout: () =>
      wrap(() => {
        setStoredSessionUserId(null);
        return { ok: true };
      }),
    me: () => wrap(() => services.getMe(currentSessionUserId ?? '')),
  },

  dashboard: {
    summary: () => wrap(() => services.getDashboardSummary(getActiveSessionUser())),
  },

  master: {
    listAll: () => wrap(() => services.listMasterData(getActiveSessionUser())),
    upsertPartNumber: (input: Parameters<typeof services.upsertPartNumber>[1]) =>
      wrap(() => services.upsertPartNumber(getActiveSessionUser(), input)),
    deactivatePartNumber: (id: string) =>
      wrap(() => services.deactivatePartNumber(getActiveSessionUser(), id)),
    upsertMaterial: (input: Parameters<typeof services.upsertMaterial>[1]) =>
      wrap(() => services.upsertMaterial(getActiveSessionUser(), input)),
    upsertSupplier: (input: Parameters<typeof services.upsertSupplier>[1]) =>
      wrap(() => services.upsertSupplier(getActiveSessionUser(), input)),
    upsertLocation: (input: Parameters<typeof services.upsertLocation>[1]) =>
      wrap(() => services.upsertLocation(getActiveSessionUser(), input)),
    upsertMachine: (input: Parameters<typeof services.upsertMachine>[1]) =>
      wrap(() => services.upsertMachine(getActiveSessionUser(), input)),
    upsertModel: (input: Parameters<typeof services.upsertModel>[1]) =>
      wrap(() => services.upsertModel(getActiveSessionUser(), input)),
    upsertBomItem: (input: Parameters<typeof services.upsertBomItem>[1]) =>
      wrap(() => services.upsertBomItem(getActiveSessionUser(), input)),
    deleteBomItem: (bomId: string) =>
      wrap(() => services.deleteBomItem(getActiveSessionUser(), bomId)),
    importPartNumbers: (rows: Parameters<typeof services.importPartNumbersBulk>[1]) =>
      wrap(() => services.importPartNumbersBulk(getActiveSessionUser(), rows)),
    logExport: (resource: string) =>
      wrap(() => services.logMasterExport(getActiveSessionUser(), resource)),
  },

  incoming: {
    list: () => wrap(() => services.listIncoming(getActiveSessionUser())),
    create: (input: Parameters<typeof services.createIncoming>[1]) =>
      wrap(() => services.createIncoming(getActiveSessionUser(), input)),
  },

  stock: {
    overview: () => wrap(() => services.getStockOverview(getActiveSessionUser())),
    byLocation: (filters?: { locationId?: string; partNumberId?: string }) =>
      wrap(() => services.getStockByLocation(getActiveSessionUser(), filters)),
    adjust: (input: Parameters<typeof services.adjustStock>[1]) =>
      wrap(() => services.adjustStock(getActiveSessionUser(), input)),
    locks: () => wrap(() => services.listStockLocks(getActiveSessionUser())),
    createLock: (input: Parameters<typeof services.createStockLock>[1]) =>
      wrap(() => services.createStockLock(getActiveSessionUser(), input)),
    releaseLock: (lockId: string) =>
      wrap(() => services.releaseStockLock(getActiveSessionUser(), lockId)),
    movements: () => wrap(() => services.listStockMovements(getActiveSessionUser())),
    serials: () => wrap(() => services.listStockSerials(getActiveSessionUser())),
  },

  productionRequests: {
    list: () => wrap(() => services.listProductionRequests(getActiveSessionUser())),
    detail: (id: string) =>
      wrap(() => services.getProductionRequestDetail(getActiveSessionUser(), id)),
    create: (input: Parameters<typeof services.createProductionRequest>[1]) =>
      wrap(() => services.createProductionRequest(getActiveSessionUser(), input)),
    update: (id: string, input: Parameters<typeof services.updateProductionRequest>[2]) =>
      wrap(() => services.updateProductionRequest(getActiveSessionUser(), id, input)),
    submit: (id: string) =>
      wrap(() => services.submitProductionRequest(getActiveSessionUser(), id)),
    cancel: (id: string, reason: string) =>
      wrap(() => services.cancelProductionRequest(getActiveSessionUser(), id, reason)),
  },

  kittings: {
    list: () => wrap(() => services.listKittings(getActiveSessionUser())),
    qrLabels: () => wrap(() => services.listAllQrLabels(getActiveSessionUser())),
    create: (input: Parameters<typeof services.createKitting>[1]) =>
      wrap(() => services.createKitting(getActiveSessionUser(), input)),
    updateDraft: (id: string, input: Parameters<typeof services.updateKittingDraft>[2]) =>
      wrap(() => services.updateKittingDraft(getActiveSessionUser(), id, input)),
    finalize: (id: string) =>
      wrap(() => services.finalizeKitting(getActiveSessionUser(), id)),
    generateQr: (id: string) =>
      wrap(() => services.generateQrForKitting(getActiveSessionUser(), id)),
    printQr: (id: string, reason?: string) =>
      wrap(() => services.printQrLabel(getActiveSessionUser(), id, reason)),
  },

  qr: {
    lookup: (code: string) => wrap(() => services.lookupQrCode(getActiveSessionUser(), code)),
    void: (code: string, reason: string) =>
      wrap(() => services.voidQrCode(getActiveSessionUser(), code, reason)),
  },

  issues: {
    list: () => wrap(() => services.listIssues(getActiveSessionUser())),
    create: (input: Parameters<typeof services.createIssueToLine>[1]) =>
      wrap(() => services.createIssueToLine(getActiveSessionUser(), input)),
    receiveByQr: (qrCode: string) =>
      wrap(() => services.receiveIssueByQr(getActiveSessionUser(), qrCode)),
  },

  usages: {
    list: () => wrap(() => services.listUsages(getActiveSessionUser())),
    create: (input: Parameters<typeof services.recordUsage>[1]) =>
      wrap(() => services.recordUsage(getActiveSessionUser(), input)),
  },

  returns: {
    list: () => wrap(() => services.listReturns(getActiveSessionUser())),
    create: (input: Parameters<typeof services.recordReturn>[1]) =>
      wrap(() => services.recordReturn(getActiveSessionUser(), input)),
  },

  traceability: {
    byQr: (code: string) => wrap(() => services.traceByQr(getActiveSessionUser(), code)),
    byLot: (lotNo: string) => wrap(() => services.traceByLot(getActiveSessionUser(), lotNo)),
    byPart: (partNo: string) => wrap(() => services.traceByPart(getActiveSessionUser(), partNo)),
    bySerial: (serialNo: string) =>
      wrap(() => services.traceBySerial(getActiveSessionUser(), serialNo)),
  },

  admin: {
    users: () => wrap(() => services.listUsers(getActiveSessionUser())),
    upsertUser: (input: Parameters<typeof services.upsertUser>[1]) =>
      wrap(() => services.upsertUser(getActiveSessionUser(), input)),
    roles: () => wrap(() => services.listRoles(getActiveSessionUser())),
    auditTrails: () => wrap(() => services.listAuditTrails(getActiveSessionUser())),
  },

  alerts: {
    list: () => wrap(() => services.listAlerts(getActiveSessionUser())),
    resolve: (id: string) => wrap(() => services.resolveAlert(getActiveSessionUser(), id)),
  },

  notifications: {
    list: () => wrap(() => services.listNotifications(getActiveSessionUser())),
    markRead: (id: string) =>
      wrap(() => services.markNotificationRead(getActiveSessionUser(), id)),
  },
};
