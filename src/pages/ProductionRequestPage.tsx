import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Plus, Send, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/api/client';
import { AppError } from '../lib/api/errors';
import { formatJakartaDate } from '../lib/api/rules';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';

export function ProductionRequestPage() {
  const { can } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState('');
  const [lineFilter, setLineFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedPrId, setSelectedPrId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Create PR Form state
  const [modelId, setModelId] = useState('mod-ctrl-x1');
  const [lineId, setLineId] = useState('loc-smt-01');
  const [workOrder, setWorkOrder] = useState('WO-2612-101');
  const [qtyPlan, setQtyPlan] = useState(100);
  const [needDate, setNeedDate] = useState('2026-12-05');
  const [customItems, setCustomItems] = useState<Array<{ partNumberId: string; qtyRequest: number }>>([]);

  const { data: master } = useQuery({
    queryKey: ['master-data'],
    queryFn: () => apiClient.master.listAll(),
  });

  const { data: prList = [] } = useQuery({
    queryKey: ['production-requests'],
    queryFn: () => apiClient.productionRequests.list(),
  });

  const { data: prDetail } = useQuery({
    queryKey: ['pr-detail', selectedPrId],
    queryFn: () => apiClient.productionRequests.detail(selectedPrId!),
    enabled: Boolean(selectedPrId),
  });

  const modelBomItems = useMemo(() => {
    if (!master) return [];
    return master.boms.filter((b) => b.modelId === modelId);
  }, [master, modelId]);

  const effectiveItems = useMemo(() => {
    if (customItems.length > 0) return customItems;
    return modelBomItems.map((b) => ({
      partNumberId: b.partNumberId,
      qtyRequest: b.qtyPer * qtyPlan,
    }));
  }, [customItems, modelBomItems, qtyPlan]);

  const filteredPrs = useMemo(() => {
    return prList.filter((pr) => {
      if (statusFilter && pr.status !== statusFilter) return false;
      if (lineFilter && pr.lineId !== lineFilter) return false;
      return true;
    });
  }, [prList, statusFilter, lineFilter]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['production-requests'] });
    queryClient.invalidateQueries({ queryKey: ['pr-detail'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
  };

  const handleCreatePr = async (autoSubmit: boolean) => {
    try {
      const pr = await apiClient.productionRequests.create({
        modelId,
        lineId,
        workOrder,
        qtyPlan: Number(qtyPlan),
        needDate,
        items: effectiveItems,
      });
      if (autoSubmit) {
        await apiClient.productionRequests.submit(pr.id);
      }
      showToast({
        variant: 'success',
        title: autoSubmit ? 'PR Dibuat & Disubmit' : 'Draft PR Disimpan',
        message: `${pr.prNo} berhasil dibuat (${pr.items.length} item BOM).`,
      });
      setShowCreate(false);
      setCustomItems([]);
      setSelectedPrId(pr.id);
      refresh();
    } catch (err) {
      const e = err as AppError;
      showToast({ variant: 'error', title: 'Gagal Buat PR', code: e.code, message: e.message });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Production Request (PR)</h1>
          <p className="mt-1 text-sm text-slate-600">
            Permintaan material produksi berdasarkan BOM model sebelum proses Kitting Warehouse.
          </p>
        </div>
        {can('pr:write') && (
          <button
            type="button"
            onClick={() => {
              setCustomItems([]);
              setShowCreate((v) => !v);
            }}
            className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-blue-900"
          >
            <Plus className="h-4 w-4" />
            <span>{showCreate ? 'Tutup Form PR' : 'Buat PR Baru'}</span>
          </button>
        )}
      </div>

      {/* Create PR Panel */}
      {showCreate && can('pr:write') && (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-bold text-slate-900">Form Production Request Baru</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="pr-model" className="mb-1 block text-xs font-semibold text-slate-700">Model</label>
              <select
                id="pr-model"
                value={modelId}
                onChange={(e) => {
                  setModelId(e.target.value);
                  setCustomItems([]);
                }}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {master?.models.map((m) => (
                  <option key={m.id} value={m.id}>{m.code} — {m.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pr-line" className="mb-1 block text-xs font-semibold text-slate-700">Target Line</label>
              <select
                id="pr-line"
                value={lineId}
                onChange={(e) => setLineId(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {master?.locations
                  .filter((l) => l.type === 'LINE')
                  .map((l) => (
                    <option key={l.id} value={l.id}>{l.code} — {l.name}</option>
                  ))}
              </select>
            </div>
            <div>
              <label htmlFor="pr-wo" className="mb-1 block text-xs font-semibold text-slate-700">Work Order</label>
              <input
                id="pr-wo"
                value={workOrder}
                onChange={(e) => setWorkOrder(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="pr-qty" className="mb-1 block text-xs font-semibold text-slate-700">Qty Plan (Board)</label>
              <input
                id="pr-qty"
                type="number"
                min={1}
                value={qtyPlan}
                onChange={(e) => {
                  setQtyPlan(Math.max(1, Number(e.target.value)));
                  setCustomItems([]);
                }}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="pr-date" className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Butuh</label>
              <input
                id="pr-date"
                type="date"
                value={needDate}
                onChange={(e) => setNeedDate(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Part Number (Sesuai BOM)</th>
                  <th className="px-4 py-2.5">Qty Request</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {effectiveItems.map((item, idx) => {
                  const pn = master?.partNumbers.find((p) => p.id === item.partNumberId);
                  return (
                    <tr key={item.partNumberId}>
                      <td className="px-4 py-2 font-mono text-xs font-semibold">
                        {pn?.partNo} <span className="font-sans font-normal text-slate-500">— {pn?.description}</span>
                      </td>
                      <td className="px-4 py-2">
                        <input
                          type="number"
                          min={1}
                          aria-label={`Qty Request ${pn?.partNo}`}
                          value={item.qtyRequest}
                          onChange={(e) => {
                            const next = [...effectiveItems];
                            next[idx] = { ...next[idx], qtyRequest: Number(e.target.value) };
                            setCustomItems(next);
                          }}
                          className="h-9 w-36 rounded border border-slate-300 px-2.5 font-mono text-sm"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => handleCreatePr(false)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Simpan Draft
            </button>
            <button
              type="button"
              onClick={() => handleCreatePr(true)}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-blue-900"
            >
              <Send className="h-4 w-4" />
              <span>Simpan & Submit PR</span>
            </button>
          </div>
        </div>
      )}

      {/* Filter & List + Detail split */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Daftar Production Request ({filteredPrs.length})
            </h2>
            <div className="flex gap-2">
              <select
                aria-label="Filter Status PR"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
              >
                <option value="">Semua Status</option>
                {['DRAFT', 'SUBMITTED', 'KITTING', 'ISSUED', 'CLOSED', 'CANCELLED'].map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <select
                aria-label="Filter Line PR"
                value={lineFilter}
                onChange={(e) => setLineFilter(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
              >
                <option value="">Semua Line</option>
                {master?.locations
                  .filter((l) => l.type === 'LINE')
                  .map((l) => (
                    <option key={l.id} value={l.id}>{l.code}</option>
                  ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">PR No / WO</th>
                  <th className="px-4 py-3">Model & Line</th>
                  <th className="px-4 py-3">Need Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPrs.map((pr) => {
                  const mod = master?.models.find((m) => m.id === pr.modelId);
                  const line = master?.locations.find((l) => l.id === pr.lineId);
                  return (
                    <tr
                      key={pr.id}
                      className={`hover:bg-slate-50/80 ${selectedPrId === pr.id ? 'bg-blue-50/40' : ''}`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-bold text-[#1E40AF]">{pr.prNo}</div>
                        <div className="font-mono text-[11px] text-slate-500">{pr.workOrder}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-semibold text-slate-800">{mod?.code}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {line?.code} · Plan {pr.qtyPlan} PCB
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {formatJakartaDate(pr.needDate)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={pr.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedPrId(pr.id)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Detail</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Detail PR */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          {!prDetail ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-sm text-slate-500">
              <p className="font-medium text-slate-700">Pilih PR untuk melihat detail progres kitting</p>
              <p className="mt-1 text-xs">Klik tombol Detail pada daftar Production Request di samping.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="font-mono text-base font-bold text-slate-900">{prDetail.pr.prNo}</h2>
                  <p className="text-xs text-slate-500">
                    WO: {prDetail.pr.workOrder} · Plan: {prDetail.pr.qtyPlan} unit
                  </p>
                </div>
                <StatusBadge status={prDetail.pr.status} />
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Progres Kitting Item PR
                </h3>
                {prDetail.itemProgress.map((item) => {
                  const pn = master?.partNumbers.find((p) => p.id === item.partNumberId);
                  const pct = Math.min(100, Math.round((item.qtyKittedTotal / item.qtyRequest) * 100));
                  return (
                    <div key={item.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {pn?.partNo}
                        </span>
                        <span className="font-mono text-xs tabular-nums text-slate-700">
                          {item.qtyKittedTotal.toLocaleString('id-ID')} / {item.qtyRequest.toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full bg-[#1E40AF]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Sisa belum di-kitting: {item.qtyRemaining.toLocaleString('id-ID')}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                {prDetail.pr.status === 'DRAFT' && can('pr:submit') && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.productionRequests.submit(prDetail.pr.id);
                      showToast({ variant: 'success', title: 'PR Disubmit ke Warehouse' });
                      refresh();
                    }}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#1E40AF] px-4 text-xs font-semibold text-white hover:bg-blue-900"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Submit PR</span>
                  </button>
                )}

                {(prDetail.pr.status === 'DRAFT' || prDetail.pr.status === 'SUBMITTED') &&
                  can('pr:write') && (
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        type="text"
                        aria-label="Alasan pembatalan PR"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Alasan batal PR..."
                        className="h-10 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiClient.productionRequests.cancel(prDetail.pr.id, cancelReason);
                            showToast({ variant: 'info', title: 'PR Dibatalkan' });
                            setCancelReason('');
                            refresh();
                          } catch (err) {
                            const e = err as AppError;
                            showToast({ variant: 'error', title: 'Gagal Batal PR', code: e.code, message: e.message });
                          }
                        }}
                        className="inline-flex h-10 items-center gap-1 rounded-lg border border-red-200 px-3 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Batalkan</span>
                      </button>
                    </div>
                  )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
