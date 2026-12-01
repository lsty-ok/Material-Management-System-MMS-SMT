import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Ban, Printer, RefreshCw, X } from 'lucide-react';
import { apiClient } from '../lib/api/client';
import { AppError } from '../lib/api/errors';
import { formatJakartaDateTime, REPRINT_REASON_THRESHOLD } from '../lib/api/rules';
import { KittingHeader, Location, ProductionRequest, QrLabel } from '../types/mms';
import { StatusBadge } from './StatusBadge';
import { useToast } from './ToastProvider';

interface QrLabelModalProps {
  kitting: KittingHeader;
  qr: QrLabel;
  pr?: ProductionRequest;
  line?: Location;
  onClose: () => void;
  onUpdated: () => void;
}

export function QrLabelModal({
  kitting,
  qr,
  pr,
  line,
  onClose,
  onUpdated,
}: QrLabelModalProps) {
  const { showToast } = useToast();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [reprintReason, setReprintReason] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [showVoidBox, setShowVoidBox] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // BR-41: Isi QR hanya kode (bukan data sensitif)
    QRCode.toDataURL(qr.qrCode, { width: 220, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [qr.qrCode]);

  const needsReprintReason = qr.printCount >= REPRINT_REASON_THRESHOLD;

  const handlePrint = async () => {
    setBusy(true);
    try {
      await apiClient.kittings.printQr(kitting.id, reprintReason);
      showToast({
        variant: 'success',
        title: 'Label QR Dicetak',
        message: `Cetak ke-${qr.printCount + 1} tercatat untuk ${qr.qrCode}.`,
      });
      setReprintReason('');
      onUpdated();
      window.setTimeout(() => {
        window.print();
      }, 120);
    } catch (err) {
      const e = err as AppError;
      showToast({
        variant: 'error',
        title: 'Gagal Cetak Label',
        code: e.code,
        message: e.message,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleVoidAndRegenerate = async () => {
    setBusy(true);
    try {
      await apiClient.qr.void(qr.qrCode, voidReason);
      const nextQr = await apiClient.kittings.generateQr(kitting.id);
      showToast({
        variant: 'success',
        title: 'QR Lama Di-void & QR Baru Dibuat',
        message: `QR baru ${nextQr.qrCode} terhubung ke histori kitting ${kitting.kittingNo}.`,
      });
      setShowVoidBox(false);
      setVoidReason('');
      onUpdated();
    } catch (err) {
      const e = err as AppError;
      showToast({
        variant: 'error',
        title: 'Gagal Void QR',
        code: e.code,
        message: e.message,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="qr-modal-title" className="text-lg font-bold text-slate-900">
              Label QR Kitting
            </h2>
            <p className="text-xs text-slate-500">
              Cetak ke-{qr.printCount} · Terakhir dicetak: {formatJakartaDateTime(qr.printedAt)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup modal label QR"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          {/* BR-44: Label minimal memuat QR, kitting no, PR no, line, tanggal */}
          <div className="qr-print-area rounded-lg border-2 border-slate-900 bg-white p-4">
            <div className="flex items-center gap-4">
              <div className="shrink-0 rounded border border-slate-200 bg-white p-1.5">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR Code ${qr.qrCode}`}
                    className="h-32 w-32 object-contain"
                  />
                ) : (
                  <div className="flex h-32 w-32 items-center justify-center font-mono text-xs text-slate-400">
                    Memuat QR...
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-base font-bold text-slate-900">
                    {qr.qrCode}
                  </span>
                  <StatusBadge status={qr.status} />
                </div>
                <div className="text-xs text-slate-700">
                  <span className="font-semibold">Kitting:</span>{' '}
                  <span className="font-mono">{kitting.kittingNo}</span>
                </div>
                <div className="text-xs text-slate-700">
                  <span className="font-semibold">PR / WO:</span>{' '}
                  <span className="font-mono">{pr?.prNo ?? '-'}</span> ({pr?.workOrder ?? '-'})
                </div>
                <div className="text-xs text-slate-700">
                  <span className="font-semibold">Tujuan Line:</span>{' '}
                  <span>{line ? `${line.code} (${line.name})` : '-'}</span>
                </div>
                <div className="text-xs text-slate-700">
                  <span className="font-semibold">Tanggal:</span>{' '}
                  <span>{formatJakartaDateTime(kitting.createdAt)}</span>
                </div>
                <div className="text-xs text-slate-700">
                  <span className="font-semibold">Jumlah Item:</span>{' '}
                  <span className="tabular-nums font-semibold">{kitting.items.length} baris</span>
                </div>
              </div>
            </div>
          </div>

          {needsReprintReason && qr.status !== 'VOID' && (
            <div className="space-y-1.5 rounded-lg border border-orange-200 bg-orange-50 p-3">
              <label
                htmlFor="reprint-reason"
                className="block text-xs font-semibold text-orange-900"
              >
                Alasan Cetak Ulang (Wajib untuk reprint ke-{qr.printCount + 1}, BR-42)
              </label>
              <input
                id="reprint-reason"
                type="text"
                value={reprintReason}
                onChange={(e) => setReprintReason(e.target.value)}
                placeholder="Contoh: Label buram / terlepas dari box"
                className="w-full rounded-md border border-orange-300 bg-white px-3 py-2 text-sm focus:border-[#EA580C] focus:outline-none"
              />
            </div>
          )}

          {showVoidBox && qr.status === 'ACTIVE' && (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3">
              <label htmlFor="void-reason" className="block text-xs font-semibold text-red-900">
                Alasan Void QR & Buat QR Baru (BR-43)
              </label>
              <input
                id="void-reason"
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Contoh: QR rusak / hilang di area staging"
                className="w-full rounded-md border border-red-300 bg-white px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowVoidBox(false)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleVoidAndRegenerate}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Konfirmasi Void & Buat QR Baru</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-6 py-4">
          {qr.status === 'ACTIVE' ? (
            <button
              type="button"
              onClick={() => setShowVoidBox((v) => !v)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
            >
              <Ban className="h-4 w-4" />
              <span>Void & Ganti QR</span>
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              {qr.status === 'USED'
                ? 'QR sudah dipakai untuk issue.'
                : `QR dibatalkan: ${qr.voidReason ?? '-'}`}
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Tutup
            </button>
            {qr.status !== 'VOID' && (
              <button
                type="button"
                disabled={busy}
                onClick={handlePrint}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E40AF] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                <span>Cetak Label ({qr.printCount})</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
