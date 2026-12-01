import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Printer, QrCode } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/api/client';
import { AppError } from '../lib/api/errors';
import { formatJakartaDateTime } from '../lib/api/rules';
import { KittingHeader, QrLabel } from '../types/mms';
import { QrLabelModal } from '../components/QrLabelModal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';

interface DraftKittingRow {
  partNumberId: string;
  include: boolean;
  lotNo: string;
  fromLocationId: string;
  qtyKitted: number;
}

export function KittingPage() {
  const { can } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [selectedPrId, setSelectedPrId] = useState('');
  const [rows, setRows] = useState<DraftKittingRow[]>([]);
  const [modalTarget, setModalTarget] = useState<{ kitting: KittingHeader; qr: QrLabel } | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: master } = useQuery({
    queryKey: ['master-data'],
    queryFn: () => apiClient.master.listAll(),
  });

  const { data: prList = [] } = useQuery({
    queryKey: ['production-requests'],
    queryFn: () => apiClient.productionRequests.list(),
  });

  const { data: kittings = [] } = useQuery({
    queryKey: ['kittings'],
    queryFn: () => apiClient.kittings.list(),
  });

  const { data: qrLabels = [] } = useQuery({
    queryKey: ['qr-labels'],
    queryFn: () => apiClient.kittings.qrLabels(),
  });

  const { data: stockLots = [] } = useQuery({
    queryKey: ['stock-by-location'],
    queryFn: () => apiClient.stock.byLocation(),
  });

  const eligiblePrs = useMemo(
    () => prList.filter((p) => p.status === 'SUBMITTED' || p.status === 'KITTING'),
    [prList]
  );

  useEffect(() => {
    if (!selectedPrId && eligiblePrs.length > 0) {
      setSelectedPrId(eligiblePrs[0].id);
    }
  }, [selectedPrId, eligiblePrs]);

  const { data: prDetail } = useQuery({
    queryKey: ['pr-detail', selectedPrId],
    queryFn: () => apiClient.productionRequests.detail(selectedPrId),
    enabled: Boolean(selectedPrId),
  });

  useEffect(() => {
    if (!prDetail) {
      setRows([]);
      return;
    }
    const nextRows: DraftKittingRow[] = prDetail.itemProgress.map((item) => {
      const fifoLot = stockLots.find(
        (s) =>
          s.partNumberId === item.partNumberId &&
          s.locationType === 'WAREHOUSE' &&
          s.qtyAvailable > 0
      );
      return {
        partNumberId: item.partNumberId,
        include: item.qtyRemaining > 0,
        lotNo: fifoLot?.lotNo ?? '',
        fromLocationId: fifoLot?.locationId ?? 'loc-wh-a1',
        qtyKitted: item.qtyRemaining,
      };
    });
    setRows(nextRows);
  }, [prDetail, stockLots]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['kittings'] });
    queryClient.invalidateQueries({ queryKey: ['qr-labels'] });
    queryClient.invalidateQueries({ queryKey: ['pr-detail'] });
    queryClient.invalidateQueries({ queryKey: ['production-requests'] });
    queryClient.invalidateQueries({ queryKey: ['stock-by-location'] });
    queryClient.invalidateQueries({ queryKey: ['stock-overview'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
  };

  // Live validation per row (BR-10, BR-12, BR-21)
  const validationErrors = useMemo(() => {
    const map = new Map<string, string>();
    if (!prDetail) return map;
    for (const r of rows) {
      if (!r.include) continue;
      const prog = prDetail.itemProgress.find((p) => p.partNumberId === r.partNumberId);
      const maxReq = prog?.qtyRemaining ?? 0;
      const lotRec = stockLots.find(
        (s) =>
          s.partNumberId === r.partNumberId &&
          s.lotNo === r.lotNo &&
          s.locationId === r.fromLocationId
      );
      if (!r.lotNo.trim()) {
        map.set(r.partNumberId, 'LOT_REQUIRED: Lot wajib dipilih/diisi');
      } else if (r.qtyKitted <= 0) {
        map.set(r.partNumberId, 'Qty harus > 0');
      } else if (r.qtyKitted > maxReq) {
        map.set(r.partNumberId, `QTY_EXCEEDS_REQUEST: Maks sisa request ${maxReq}`);
      } else if (!lotRec || r.qtyKitted > lotRec.qtyAvailable) {
        map.set(
          r.partNumberId,
          `INSUFFICIENT_STOCK: Tersedia di lot ${lotRec?.qtyAvailable ?? 0}`
        );
      }
    }
    return map;
  }, [rows, prDetail, stockLots]);

  const handleCreateKitting = async (autoFinalize: boolean) => {
    const selectedItems = rows
      .filter((r) => r.include)
      .map((r) => ({
        partNumberId: r.partNumberId,
        lotNo: r.lotNo,
        qtyKitted: Number(r.qtyKitted),
        fromLocationId: r.fromLocationId,
      }));
    if (selectedItems.length === 0) {
      showToast({ variant: 'error', title: 'Pilih minimal 1 item untuk kitting' });
      return;
    }

    setBusy(true);
    try {
      const kit = await apiClient.kittings.create({
        prId: selectedPrId,
        warehouseId: 'loc-wh-a1',
        items: selectedItems,
      });

      if (autoFinalize) {
        await apiClient.kittings.finalize(kit.id);
        const qr = await apiClient.kittings.generateQr(kit.id);
        showToast({
          variant: 'success',
          title: 'Kitting Selesai & QR Dibuat',
          message: `Kitting ${kit.kittingNo} finalized dengan QR ${qr.qrCode}.`,
        });
        const pr = prList.find((p) => p.id === kit.prId);
        setModalTarget({ kitting: { ...kit, status: 'KITTED' }, qr });
        void pr;
      } else {
        showToast({
          variant: 'success',
          title: 'Draft Kitting Disimpan',
          message: `${kit.kittingNo} disimpan sebagai DRAFT.`,
        });
      }
      refresh();
    } catch (err) {
      const e = err as AppError;
      showToast({
        variant: 'error',
        title: 'Validasi Kitting Gagal',
        code: e.code,
        message: e.message,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Kitting & Generate QR Code
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Siapkan material sesuai PR & BOM dengan saran lot FIFO, validasi qty live, finalize stok, dan cetak label QR unik.
        </p>
      </div>

      {/* Form Kitting Baru */}
      {can('kitting:write') && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Form Penyiapan Kitting dari PR
              </h2>
              <p className="text-xs text-slate-500">
                Validasi live: Qty Kitted &le; Sisa Request, Part sesuai BOM, Lot wajib, Stok tersedia (On-Hand &minus; Locked).
              </p>
            </div>
            <div className="w-full sm:w-80">
              <label htmlFor="kit-pr-select" className="sr-only">
                Pilih Production Request
              </label>
              <select
                id="kit-pr-select"
                value={selectedPrId}
                onChange={(e) => setSelectedPrId(e.target.value)}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold"
              >
                {eligiblePrs.length === 0 ? (
                  <option value="">Tidak ada PR SUBMITTED / KITTING</option>
                ) : (
                  eligiblePrs.map((pr) => {
                    const line = master?.locations.find((l) => l.id === pr.lineId);
                    return (
                      <option key={pr.id} value={pr.id}>
                        {pr.prNo} · {line?.code} · {pr.workOrder} ({pr.status})
                      </option>
                    );
                  })
                )}
              </select>
            </div>
          </div>

          {prDetail && (
            <>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-3">Pilih</th>
                      <th className="px-3 py-3">Part Number</th>
                      <th className="px-3 py-3 text-right">Sisa Request</th>
                      <th className="px-3 py-3">Lot / Lokasi (FIFO)</th>
                      <th className="px-3 py-3">Qty Kitted</th>
                      <th className="px-3 py-3">Validasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row, idx) => {
                      const prog = prDetail.itemProgress.find(
                        (p) => p.partNumberId === row.partNumberId
                      );
                      const pn = master?.partNumbers.find((p) => p.id === row.partNumberId);
                      const partLots = stockLots.filter(
                        (s) =>
                          s.partNumberId === row.partNumberId &&
                          s.locationType === 'WAREHOUSE' &&
                          s.qtyAvailable > 0
                      );
                      const liveErr = validationErrors.get(row.partNumberId);
                      return (
                        <tr
                          key={row.partNumberId}
                          className={liveErr ? 'bg-red-50/40' : 'hover:bg-slate-50/60'}
                        >
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Pilih item ${pn?.partNo}`}
                              checked={row.include}
                              disabled={(prog?.qtyRemaining ?? 0) <= 0}
                              onChange={(e) => {
                                const next = [...rows];
                                next[idx] = { ...next[idx], include: e.target.checked };
                                setRows(next);
                              }}
                              className="h-4 w-4 rounded border-slate-300"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <div className="font-mono text-xs font-semibold text-slate-900">
                              {pn?.partNo}
                            </div>
                            <div className="text-xs text-slate-500">{pn?.description}</div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                            {(prog?.qtyRemaining ?? 0).toLocaleString('id-ID')}
                            <div className="text-[11px] font-normal text-slate-400">
                              Req: {(prog?.qtyRequest ?? 0).toLocaleString('id-ID')}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <select
                              aria-label={`Pilih Lot FIFO ${pn?.partNo}`}
                              disabled={!row.include}
                              value={`${row.fromLocationId}::${row.lotNo}`}
                              onChange={(e) => {
                                const [locId, lot] = e.target.value.split('::');
                                const next = [...rows];
                                next[idx] = {
                                  ...next[idx],
                                  fromLocationId: locId ?? '',
                                  lotNo: lot ?? '',
                                };
                                setRows(next);
                              }}
                              className="h-9 w-full min-w-[210px] rounded border border-slate-300 bg-white px-2 font-mono text-xs"
                            >
                              {partLots.length === 0 ? (
                                <option value="::">Stok Gudang Kosong</option>
                              ) : (
                                partLots.map((l) => (
                                  <option key={l.id} value={`${l.locationId}::${l.lotNo}`}>
                                    {l.isFifoRecommended ? '[FIFO] ' : ''}
                                    {l.lotNo} · {l.locationCode} (Tersedia: {l.qtyAvailable})
                                  </option>
                                ))
                              )}
                            </select>
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              aria-label={`Qty Kitted ${pn?.partNo}`}
                              disabled={!row.include}
                              value={row.qtyKitted}
                              onChange={(e) => {
                                const next = [...rows];
                                next[idx] = { ...next[idx], qtyKitted: Number(e.target.value) };
                                setRows(next);
                              }}
                              className={`h-9 w-28 rounded border px-2.5 font-mono text-sm tabular-nums ${
                                liveErr ? 'border-red-500 bg-red-50 text-red-900' : 'border-slate-300'
                              }`}
                            />
                          </td>
                          <td className="px-3 py-3">
                            {!row.include ? (
                              <span className="text-xs text-slate-400">Dilewati</span>
                            ) : liveErr ? (
                              <span className="text-xs font-semibold text-[#DC2626]">{liveErr}</span>
                            ) : (
                              <span className="text-xs font-semibold text-[#15803D]">Valid</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCreateKitting(false)}
                  className="h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Simpan Draft Kitting
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCreateKitting(true)}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E40AF] px-5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
                >
                  <QrCode className="h-4 w-4" />
                  <span>Finalize Kitting & Generate QR</span>
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* Daftar Kitting & QR */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Daftar Kitting & Label QR ({kittings.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">No Kitting</th>
                <th className="px-4 py-3">PR & Line</th>
                <th className="px-4 py-3">Item & Total Qty</th>
                <th className="px-4 py-3">Status Kitting</th>
                <th className="px-4 py-3">QR Code</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {kittings.map((k) => {
                const pr = prList.find((p) => p.id === k.prId);
                const line = pr ? master?.locations.find((l) => l.id === pr.lineId) : undefined;
                const activeQr = qrLabels.find((q) => q.kittingId === k.id && q.status !== 'VOID');
                const totalQty = k.items.reduce((acc, i) => acc + i.qtyKitted, 0);
                return (
                  <tr key={k.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-bold text-slate-900">{k.kittingNo}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {formatJakartaDateTime(k.createdAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-[#1E40AF]">
                        {pr?.prNo ?? '-'}
                      </div>
                      <div className="text-xs text-slate-500">{line?.code ?? '-'}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {k.items.length} part · {totalQty.toLocaleString('id-ID')} unit
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={k.status} />
                    </td>
                    <td className="px-4 py-3">
                      {activeQr ? (
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {activeQr.qrCode}
                          </span>
                          <StatusBadge status={activeQr.status} />
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Belum ada QR</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {k.status === 'DRAFT' && can('kitting:write') && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiClient.kittings.finalize(k.id);
                                showToast({ variant: 'success', title: `${k.kittingNo} Finalized` });
                                refresh();
                              } catch (err) {
                                const e = err as AppError;
                                showToast({ variant: 'error', title: 'Gagal Finalize', code: e.code, message: e.message });
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Finalize</span>
                          </button>
                        )}
                        {k.status === 'KITTED' && !activeQr && can('kitting:qr') && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const qr = await apiClient.kittings.generateQr(k.id);
                                showToast({
                                  variant: 'success',
                                  title: 'QR Code Dibuat',
                                  message: qr.qrCode,
                                });
                                refresh();
                                setModalTarget({ kitting: k, qr });
                              } catch (err) {
                                const e = err as AppError;
                                showToast({ variant: 'error', title: 'Gagal Buat QR', code: e.code, message: e.message });
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            <span>Generate QR</span>
                          </button>
                        )}
                        {activeQr && (
                          <button
                            type="button"
                            onClick={() => setModalTarget({ kitting: k, qr: activeQr })}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>Label QR</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {modalTarget && (
        <QrLabelModal
          kitting={
            kittings.find((x) => x.id === modalTarget.kitting.id) ?? modalTarget.kitting
          }
          qr={
            qrLabels.find(
              (q) => q.kittingId === modalTarget.kitting.id && q.status !== 'VOID'
            ) ?? modalTarget.qr
          }
          pr={prList.find((p) => p.id === modalTarget.kitting.prId)}
          line={master?.locations.find(
            (l) => l.id === prList.find((p) => p.id === modalTarget.kitting.prId)?.lineId
          )}
          onClose={() => setModalTarget(null)}
          onUpdated={refresh}
        />
      )}
    </div>
  );
}
