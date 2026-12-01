import { KittingStatus, PrStatus, QrStatus, StockByLocation, StockLock } from '../../types/mms';
import { AppError } from './errors';

export const ADJUSTMENT_APPROVAL_THRESHOLD = 500;
export const REPRINT_REASON_THRESHOLD = 2;

export function formatQrCode(date: Date, sequence: number): string {
  // BR-40: KIT-YYYYMMDD-NNNN (urut harian, Asia/Jakarta date)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `KIT-${y}${m}${d}-${String(sequence).padStart(4, '0')}`;
}

export function formatDocNo(prefix: string, date: Date, sequence: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${prefix}-${y}${m}${d}-${String(sequence).padStart(4, '0')}`;
}

export function formatJakartaDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso)) + ' WIB';
  } catch {
    return iso;
  }
}

export function formatJakartaDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

const PR_TRANSITIONS: Record<PrStatus, PrStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['KITTING', 'CANCELLED'],
  KITTING: ['ISSUED', 'CLOSED'],
  ISSUED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

const KITTING_TRANSITIONS: Record<KittingStatus, KittingStatus[]> = {
  DRAFT: ['KITTED', 'CANCELLED'],
  KITTED: ['ISSUED'],
  ISSUED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

const QR_TRANSITIONS: Record<QrStatus, QrStatus[]> = {
  ACTIVE: ['USED', 'VOID'],
  USED: [],
  VOID: [],
};

export function assertPrTransition(from: PrStatus, to: PrStatus): void {
  if (!PR_TRANSITIONS[from].includes(to)) {
    throw new AppError(
      'INVALID_STATUS_TRANSITION',
      `Transisi status PR tidak valid: ${from} → ${to}.`
    );
  }
}

export function assertKittingTransition(from: KittingStatus, to: KittingStatus): void {
  if (!KITTING_TRANSITIONS[from].includes(to)) {
    throw new AppError(
      'INVALID_STATUS_TRANSITION',
      `Transisi status Kitting tidak valid: ${from} → ${to}.`
    );
  }
}

export function assertQrTransition(from: QrStatus, to: QrStatus): void {
  if (!QR_TRANSITIONS[from].includes(to)) {
    throw new AppError(
      'INVALID_STATUS_TRANSITION',
      `Transisi status QR tidak valid: ${from} → ${to}.`
    );
  }
}

export function computeLockedQtyForLot(
  stockByLocationId: string,
  locks: StockLock[]
): number {
  return locks
    .filter((l) => l.stockByLocationId === stockByLocationId && !l.releasedAt)
    .reduce((acc, l) => acc + l.qty, 0);
}

export function computeAvailableForLot(
  lotRecord: StockByLocation,
  locks: StockLock[]
): number {
  // BR-21: stok tersedia = on hand - locked
  const locked = computeLockedQtyForLot(lotRecord.id, locks);
  return Math.max(0, lotRecord.qty - locked);
}

export function sortLotsFifo(lots: StockByLocation[]): StockByLocation[] {
  // BR-25: FIFO berdasarkan receivedAt (tertua dulu)
  return [...lots].sort(
    (a, b) => new Date(a.receivedAt).getTime() - new Date(b.receivedAt).getTime()
  );
}

export function isKittingReadyToClose(
  totalIssued: number,
  totalUsed: number,
  totalReturned: number
): boolean {
  // BR-35: Kitting CLOSED otomatis saat total usage + return = total issued
  return totalIssued > 0 && Math.abs(totalUsed + totalReturned - totalIssued) < 0.0001;
}
