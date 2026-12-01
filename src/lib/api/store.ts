import { createSeedState, MmsDatabaseState } from './seed';

const STORAGE_KEY = 'mms_smt_store_v1';

function canUseLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function loadInitialState(): MmsDatabaseState {
  if (canUseLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MmsDatabaseState;
        if (parsed && Array.isArray(parsed.partNumbers) && Array.isArray(parsed.users)) {
          return parsed;
        }
      }
    } catch {
      // ignore corrupted storage and fall back to seed
    }
  }
  return createSeedState();
}

let dbState: MmsDatabaseState = loadInitialState();

export function getDb(): MmsDatabaseState {
  return dbState;
}

export function saveDb(): void {
  if (canUseLocalStorage()) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dbState));
    } catch {
      // ignore quota errors
    }
  }
}

export function resetDb(freshState?: MmsDatabaseState): MmsDatabaseState {
  dbState = freshState ?? createSeedState();
  saveDb();
  return dbState;
}

export function runInTransaction<T>(fn: (db: MmsDatabaseState) => T): T {
  // Deep clone snapshot for atomic rollback on any AppError / exception (BR-22)
  const snapshot = structuredClone(dbState);
  try {
    const result = fn(dbState);
    saveDb();
    return result;
  } catch (err) {
    dbState = snapshot;
    throw err;
  }
}

export function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}
