import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, SlidersHorizontal, Unlock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/api/client';
import { AppError } from '../lib/api/errors';
import { formatJakartaDateTime } from '../lib/api/rules';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';

type StockTab = 'onhand' | 'bylocation' | 'locks' | 'adjustment' | 'movements';

export function StockPage() {
  const { can } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<StockTab>('onhand');
  const [search, setSearch] = useState('');
  const [filterLocId, setFilterLocId] = useState('');
  const [filterPartId, setFilterPartId] = useState('');

  // Adjustment Form
  const [adjForm, setAdjForm] = useState({
    partNumberId: 'pn-001',
    locationId: 'loc-wh-a1',
    lotNo: 'LOT-Y2610-A',
    qtyDiff: 0,
    reason: '',
  });

  // Lock Form
  const [lockForm, setLockForm] = useState({
    stockByLocationId: '',
    qty: 100,
    reason: '',
  });

  const { data: master } = useQuery({
    queryKey: ['master-data'],
    queryFn: () => apiClient.master.listAll(),
  });

  const { data: overview = [] } = useQuery({
    queryKey: ['stock-overview'],
    queryFn: () => apiClient.stock.overview(),
  });

  const { data: byLocation = [] } = useQuery({
    queryKey: ['stock-by-location', filterLocId, filterPartId],
    queryFn: () =>
      apiClient.stock.byLocation({
        locationId: filterLocId || undefined,
        partNumberId: filterPartId || undefined,
      }),
  });

  const { data: locks = [] } = useQuery({
    queryKey: ['stock-locks'],
    queryFn: () => apiClient.stock.locks(),
  });

  const { data: movements = [] } = useQuery({
    queryKey: ['stock-movements'],
    queryFn: () => apiClient.stock.movements(),
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['stock-overview'] });
    queryClient.invalidateQueries({ queryKey: ['stock-by-location'] });
    queryClient.invalidateQueries({ queryKey: ['stock-locks'] });
    queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
  };

  const filteredOverview = useMemo(() => {
    const q = search.trim().toLowerCase();
    return overview.filter(
      (s) =>
        !q ||
        s.partNo.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
    );
  }, [overview, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Manajemen Stok Gudang</h1>
        <p className="mt-1 text-sm text-slate-600">
          Pantau stok on-hand, stok per lokasi & lot (urut FIFO), kunci stok, adjustment, dan riwayat pergerakan.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
        {(
          [
            ['onhand', 'Stok On-Hand'],
            ['bylocation', 'By Location & Lot (FIFO)'],
            ['locks', 'Stock Lock'],
            ...(can('stock:adjust') ? [['adjustment', 'Adjustment Stok']] : []),
            ['movements', 'Movement History'],
          ] as Array<[StockTab, string]>
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
              tab === k
                ? 'bg-[#1E40AF] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ON-HAND */}
      {tab === 'onhand' && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Stok On-Hand per Part Number ({filteredOverview.length})
            </h2>
            <input
              type="search"
              aria-label="Cari Part Number"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari part no atau deskripsi..."
              className="h-9 w-64 rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Part Number</th>
                  <th className="px-4 py-3 text-right">On-Hand</th>
                  <th className="px-4 py-3 text-right">Locked</th>
                  <th className="px-4 py-3 text-right">Tersedia</th>
                  <th className="px-4 py-3 text-right">Min Stok</th>
                  <th className="px-4 py-3">Kondisi</th>
                  <th className="px-4 py-3 text-right">Detail Lot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOverview.map((s) => {
                  const isShortage = s.qtyOnHand < s.minStock;
                  return (
                    <tr key={s.partNumberId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <div className="font-mono text-xs font-semibold text-slate-900">{s.partNo}</div>
                        <div className="text-xs text-slate-500">{s.description}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                        {s.qtyOnHand.toLocaleString('id-ID')} {s.uom}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[#EA580C]">
                        {s.qtyLocked.toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-bold tabular-nums text-[#15803D]">
                        {s.qtyAvailable.toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-slate-500">
                        {s.minStock.toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge
                          status={isShortage ? 'SHORTAGE' : 'RECEIVED'}
                          label={isShortage ? 'LOW STOCK' : 'AMAN'}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setFilterPartId(s.partNumberId);
                            setTab('bylocation');
                          }}
                          className="text-xs font-semibold text-[#1E40AF] hover:underline"
                        >
                          Lihat Lot
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BY LOCATION */}
      {tab === 'bylocation' && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Stok per Lokasi & Lot (Diurutkan FIFO)
            </h2>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter Lokasi"
                value={filterLocId}
                onChange={(e) => setFilterLocId(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">Semua Lokasi</option>
                {master?.locations
                  .filter((l) => l.type === 'WAREHOUSE')
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </option>
                  ))}
              </select>
              <select
                aria-label="Filter Part"
                value={filterPartId}
                onChange={(e) => setFilterPartId(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">Semua Part</option>
                {master?.partNumbers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.partNo}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Part Number</th>
                  <th className="px-4 py-3">Lokasi</th>
                  <th className="px-4 py-3">Lot / Batch</th>
                  <th className="px-4 py-3">Tanggal Masuk</th>
                  <th className="px-4 py-3 text-right">On-Hand</th>
                  <th className="px-4 py-3 text-right">Locked</th>
                  <th className="px-4 py-3 text-right">Tersedia</th>
                  <th className="px-4 py-3">Saran FIFO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {byLocation.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900">
                      {row.partNo}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">{row.locationCode}</td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{row.lotNo}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                      {formatJakartaDateTime(row.receivedAt)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                      {row.qty.toLocaleString('id-ID')} {row.uom}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[#EA580C]">
                      {row.qtyLocked.toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-bold tabular-nums text-[#15803D]">
                      {row.qtyAvailable.toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.isFifoRecommended ? (
                        <StatusBadge status="SUBMITTED" label="PRIORITAS FIFO" />
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STOCK LOCKS */}
      {tab === 'locks' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {can('stock:lock') && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiClient.stock.createLock({
                    stockByLocationId: lockForm.stockByLocationId || byLocation[0]?.id || '',
                    qty: Number(lockForm.qty),
                    reason: lockForm.reason,
                  });
                  showToast({ variant: 'success', title: 'Stok Berhasil Dikunci' });
                  setLockForm({ ...lockForm, reason: '' });
                  refreshAll();
                } catch (err) {
                  const ex = err as AppError;
                  showToast({ variant: 'error', title: 'Gagal Kunci Stok', code: ex.code, message: ex.message });
                }
              }}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4"
            >
              <h2 className="font-display text-base font-bold text-slate-900">Kunci Stok (Stock Lock)</h2>
              <div>
                <label htmlFor="lock-sbl" className="mb-1 block text-xs font-semibold text-slate-700">
                  Pilih Part / Lokasi / Lot
                </label>
                <select
                  id="lock-sbl"
                  value={lockForm.stockByLocationId || byLocation[0]?.id || ''}
                  onChange={(e) => setLockForm({ ...lockForm, stockByLocationId: e.target.value })}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs"
                >
                  {byLocation.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.partNo} · {s.lotNo} ({s.locationCode}) — Sisa: {s.qtyAvailable}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="lock-qty" className="mb-1 block text-xs font-semibold text-slate-700">
                  Qty Dikunci
                </label>
                <input
                  id="lock-qty"
                  type="number"
                  min={1}
                  required
                  value={lockForm.qty}
                  onChange={(e) => setLockForm({ ...lockForm, qty: Number(e.target.value) })}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="lock-reason" className="mb-1 block text-xs font-semibold text-slate-700">
                  Alasan Kunci Stok
                </label>
                <input
                  id="lock-reason"
                  required
                  value={lockForm.reason}
                  onChange={(e) => setLockForm({ ...lockForm, reason: e.target.value })}
                  placeholder="Contoh: Karantina QA / Reservasi WO khusus"
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#EA580C] text-sm font-semibold text-white hover:bg-orange-700"
              >
                <Lock className="h-4 w-4" />
                <span>Kunci Stok</span>
              </button>
            </form>
          )}

          <div className={`overflow-x-auto rounded-xl border border-slate-200 bg-white ${can('stock:lock') ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Part & Lot</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3">Alasan</th>
                  <th className="px-4 py-3">Status</th>
                  {can('stock:lock') && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {locks.map((lk) => {
                  const sbl = byLocation.find((s) => s.id === lk.stockByLocationId);
                  return (
                    <tr key={lk.id}>
                      <td className="px-4 py-2.5 font-mono text-xs">
                        {sbl ? `${sbl.partNo} · ${sbl.lotNo}` : lk.stockByLocationId}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                        {lk.qty.toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{lk.reason}</td>
                      <td className="px-4 py-2.5">
                        <StatusBadge
                          status={lk.releasedAt ? 'CLOSED' : 'KITTED'}
                          label={lk.releasedAt ? 'DILEPAS' : 'TERKUNCI'}
                        />
                      </td>
                      {can('stock:lock') && (
                        <td className="px-4 py-2.5 text-right">
                          {!lk.releasedAt && (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiClient.stock.releaseLock(lk.id);
                                showToast({ variant: 'success', title: 'Kunci Stok Dilepas' });
                                refreshAll();
                              }}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              <span>Lepas</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ADJUSTMENT */}
      {tab === 'adjustment' && can('stock:adjust') && (
        <div className="max-w-xl rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-bold text-slate-900">
            Penyesuaian Stok (Stock Adjustment)
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Alasan wajib diisi. Selisih &ge; 500 unit memerlukan hak akses Admin (BR-24).
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.stock.adjust({
                  partNumberId: adjForm.partNumberId,
                  locationId: adjForm.locationId,
                  lotNo: adjForm.lotNo,
                  qtyDiff: Number(adjForm.qtyDiff),
                  reason: adjForm.reason,
                });
                showToast({ variant: 'success', title: 'Adjustment Stok Berhasil' });
                setAdjForm({ ...adjForm, qtyDiff: 0, reason: '' });
                refreshAll();
              } catch (err) {
                const ex = err as AppError;
                showToast({ variant: 'error', title: 'Adjustment Ditolak', code: ex.code, message: ex.message });
              }
            }}
            className="mt-4 space-y-4"
          >
            <div>
              <label htmlFor="adj-pn" className="mb-1 block text-xs font-semibold text-slate-700">Part Number</label>
              <select
                id="adj-pn"
                value={adjForm.partNumberId}
                onChange={(e) => setAdjForm({ ...adjForm, partNumberId: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {master?.partNumbers.map((p) => (
                  <option key={p.id} value={p.id}>{p.partNo} — {p.description}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="adj-loc" className="mb-1 block text-xs font-semibold text-slate-700">Lokasi</label>
                <select
                  id="adj-loc"
                  value={adjForm.locationId}
                  onChange={(e) => setAdjForm({ ...adjForm, locationId: e.target.value })}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {master?.locations
                    .filter((l) => l.type === 'WAREHOUSE')
                    .map((l) => (
                      <option key={l.id} value={l.id}>{l.code}</option>
                    ))}
                </select>
              </div>
              <div>
                <label htmlFor="adj-lot" className="mb-1 block text-xs font-semibold text-slate-700">Nomor Lot</label>
                <input
                  id="adj-lot"
                  required
                  value={adjForm.lotNo}
                  onChange={(e) => setAdjForm({ ...adjForm, lotNo: e.target.value })}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="adj-diff" className="mb-1 block text-xs font-semibold text-slate-700">
                Selisih Qty (gunakan minus untuk pengurangan, misal -50)
              </label>
              <input
                id="adj-diff"
                type="number"
                required
                value={adjForm.qtyDiff}
                onChange={(e) => setAdjForm({ ...adjForm, qtyDiff: Number(e.target.value) })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="adj-reason" className="mb-1 block text-xs font-semibold text-slate-700">Alasan Adjustment</label>
              <input
                id="adj-reason"
                required
                value={adjForm.reason}
                onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
                placeholder="Hasil stock opname fisik rak A1"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E40AF] px-5 text-sm font-semibold text-white hover:bg-blue-900"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Simpan Adjustment</span>
            </button>
          </form>
        </div>
      )}

      {/* MOVEMENT HISTORY */}
      {tab === 'movements' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Waktu (WIB)</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">Part Number</th>
                <th className="px-4 py-3">Lot</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3">Dari → Ke</th>
                <th className="px-4 py-3">QR Kitting</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((m) => {
                const pn = master?.partNumbers.find((p) => p.id === m.partNumberId);
                const fromLoc = master?.locations.find((l) => l.id === m.fromLocationId);
                const toLoc = master?.locations.find((l) => l.id === m.toLocationId);
                return (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                      {formatJakartaDateTime(m.createdAt)}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={m.type} />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{pn?.partNo ?? m.partNumberId}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{m.lotNo ?? '-'}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-bold tabular-nums">
                      {m.qty > 0 ? `+${m.qty.toLocaleString('id-ID')}` : m.qty.toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                      {fromLoc?.code ?? '-'} → {toLoc?.code ?? '-'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-[#1E40AF]">
                      {m.qrCode ?? '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
