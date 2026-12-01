import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Cpu, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/api/client';
import { AppError } from '../lib/api/errors';
import { formatJakartaDateTime } from '../lib/api/rules';
import { playScanFeedback, ScanInput } from '../components/ScanInput';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';

export function LineOpsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [scanQr, setScanQr] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'usage' | 'return'>('usage');

  // Usage state
  const [selectedIssueId, setSelectedIssueId] = useState('');
  const [usagePartLot, setUsagePartLot] = useState('');
  const [usageQty, setUsageQty] = useState(100);
  const [machineId, setMachineId] = useState('');

  // Return state
  const [returnQrCode, setReturnQrCode] = useState('');
  const [returnPartLot, setReturnPartLot] = useState('');
  const [returnQty, setReturnQty] = useState(50);
  const [returnLocId, setReturnLocId] = useState('loc-wh-a1');
  const [returnReason, setReturnReason] = useState('');

  const { data: master } = useQuery({
    queryKey: ['master-data'],
    queryFn: () => apiClient.master.listAll(),
  });

  const { data: issues = [] } = useQuery({
    queryKey: ['issues'],
    queryFn: () => apiClient.issues.list(),
  });

  const { data: kittings = [] } = useQuery({
    queryKey: ['kittings'],
    queryFn: () => apiClient.kittings.list(),
  });

  const { data: usages = [] } = useQuery({
    queryKey: ['usages'],
    queryFn: () => apiClient.usages.list(),
  });

  const { data: returns = [] } = useQuery({
    queryKey: ['returns'],
    queryFn: () => apiClient.returns.list(),
  });

  const receivedIssues = useMemo(
    () => issues.filter((i) => i.status === 'RECEIVED'),
    [issues]
  );

  const pendingReceiveIssues = useMemo(
    () => issues.filter((i) => i.status === 'ISSUED'),
    [issues]
  );

  useEffect(() => {
    if (!selectedIssueId && receivedIssues.length > 0) {
      setSelectedIssueId(receivedIssues[0].id);
    }
  }, [receivedIssues, selectedIssueId]);

  const activeIssue = useMemo(
    () => receivedIssues.find((i) => i.id === selectedIssueId),
    [receivedIssues, selectedIssueId]
  );

  const activeKitting = useMemo(
    () => kittings.find((k) => k.id === activeIssue?.kittingId),
    [kittings, activeIssue]
  );

  const lineMachines = useMemo(() => {
    if (!master || !activeIssue) return [];
    return master.machines.filter((m) => m.lineLocationId === activeIssue.lineId && m.isActive);
  }, [master, activeIssue]);

  useEffect(() => {
    if (activeKitting && activeKitting.items.length > 0) {
      const first = activeKitting.items[0];
      setUsagePartLot(`${first.partNumberId}::${first.lotNo}`);
    }
  }, [activeKitting]);

  useEffect(() => {
    if (lineMachines.length > 0 && !lineMachines.some((m) => m.id === machineId)) {
      setMachineId(lineMachines[0].id);
    }
  }, [lineMachines, machineId]);

  // For Return tab: find issue matching returnQrCode
  const returnIssue = useMemo(
    () =>
      receivedIssues.find(
        (i) => i.qrCode.toUpperCase() === returnQrCode.trim().toUpperCase()
      ) ?? activeIssue,
    [receivedIssues, returnQrCode, activeIssue]
  );

  const returnKitting = useMemo(
    () => kittings.find((k) => k.id === returnIssue?.kittingId),
    [kittings, returnIssue]
  );

  useEffect(() => {
    if (returnIssue && !returnQrCode) {
      setReturnQrCode(returnIssue.qrCode);
    }
  }, [returnIssue, returnQrCode]);

  useEffect(() => {
    if (returnKitting && returnKitting.items.length > 0) {
      const first = returnKitting.items[0];
      setReturnPartLot(`${first.partNumberId}::${first.lotNo}`);
    }
  }, [returnKitting]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['issues'] });
    queryClient.invalidateQueries({ queryKey: ['kittings'] });
    queryClient.invalidateQueries({ queryKey: ['usages'] });
    queryClient.invalidateQueries({ queryKey: ['returns'] });
    queryClient.invalidateQueries({ queryKey: ['stock-overview'] });
    queryClient.invalidateQueries({ queryKey: ['stock-by-location'] });
    queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
  };

  const handleReceive = async (code: string) => {
    setScanError(null);
    try {
      const rec = await apiClient.issues.receiveByQr(code);
      playScanFeedback(true);
      showToast({
        variant: 'success',
        title: 'Material Diterima di Line',
        message: `${rec.issueNo} (${rec.qrCode}) kini berstatus RECEIVED.`,
      });
      setScanQr('');
      setSelectedIssueId(rec.id);
      setReturnQrCode(rec.qrCode);
      refresh();
    } catch (err) {
      const e = err as AppError;
      playScanFeedback(false);
      setScanError(`[${e.code}] ${e.message}`);
      showToast({ variant: 'error', title: 'Terima Line Gagal', code: e.code, message: e.message });
    }
  };

  const getRemainingForLineItem = (issueId: string, partId: string, lotNo: string, issuedQty: number) => {
    const used = usages
      .filter((u) => u.issueId === issueId && u.partNumberId === partId && u.lotNo === lotNo)
      .reduce((acc, u) => acc + u.qty, 0);
    const ret = returns
      .filter((r) => r.issueId === issueId && r.partNumberId === partId && r.lotNo === lotNo)
      .reduce((acc, r) => acc + r.qty, 0);
    return Math.max(0, issuedQty - used - ret);
  };

  const warehouseLocs = master?.locations.filter((l) => l.type === 'WAREHOUSE' && l.isActive) ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Operasional Line SMT (Terima, Usage & Return)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {user?.assignedLineName
            ? `Operator Line ditugaskan di: ${user.assignedLineName}`
            : 'Scan QR saat terima material di line, lalu catat pemakaian ke mesin atau return sisa ke gudang.'}
        </p>
      </div>

      {/* Step 1: Terima di Line */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <ScanInput
          label="1. Scan QR untuk Konfirmasi Terima di Line"
          value={scanQr}
          onChange={setScanQr}
          onScanSubmit={handleReceive}
          submitLabel="Konfirmasi Terima"
          error={scanError}
        />

        {pendingReceiveIssues.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold">Menunggu Diterima:</span>
            {pendingReceiveIssues.map((iss) => (
              <button
                key={iss.id}
                type="button"
                onClick={() => handleReceive(iss.qrCode)}
                className="inline-flex items-center gap-1 rounded-md border border-orange-200 bg-orange-50 px-2.5 py-1 font-mono font-semibold text-[#EA580C] hover:bg-orange-100"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{iss.qrCode}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Step 2: Usage / Return Tabs */}
      <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('usage')}
          className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === 'usage' ? 'bg-[#1E40AF] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Pemakaian di Mesin (Usage / Backflush)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('return')}
          className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === 'return' ? 'bg-[#6D28D9] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Return Material Sisa (Scan QR)
        </button>
      </div>

      {activeTab === 'usage' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const [partId, lot] = usagePartLot.split('::');
              try {
                await apiClient.usages.create({
                  issueId: selectedIssueId,
                  partNumberId: partId,
                  lotNo: lot,
                  qty: Number(usageQty),
                  machineId,
                });
                showToast({
                  variant: 'success',
                  title: 'Usage Tercatat ke Mesin',
                  message: `${usageQty} unit dicatat pada mesin.`,
                });
                refresh();
              } catch (err) {
                const ex = err as AppError;
                showToast({ variant: 'error', title: 'Gagal Catat Usage', code: ex.code, message: ex.message });
              }
            }}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              Form Pemakaian Material (Usage)
            </h2>
            <div>
              <label htmlFor="usg-issue" className="mb-1 block text-xs font-semibold text-slate-700">
                QR Issue (Berstatus RECEIVED)
              </label>
              <select
                id="usg-issue"
                value={selectedIssueId}
                onChange={(e) => setSelectedIssueId(e.target.value)}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm"
              >
                {receivedIssues.length === 0 ? (
                  <option value="">Belum ada material RECEIVED di line</option>
                ) : (
                  receivedIssues.map((iss) => {
                    const line = master?.locations.find((l) => l.id === iss.lineId);
                    return (
                      <option key={iss.id} value={iss.id}>
                        {iss.qrCode} · {line?.code} ({iss.issueNo})
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            <div>
              <label htmlFor="usg-part" className="mb-1 block text-xs font-semibold text-slate-700">
                Part & Lot
              </label>
              <select
                id="usg-part"
                value={usagePartLot}
                onChange={(e) => setUsagePartLot(e.target.value)}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs"
              >
                {activeKitting?.items.map((item) => {
                  const pn = master?.partNumbers.find((p) => p.id === item.partNumberId);
                  const rem = getRemainingForLineItem(
                    activeIssue!.id,
                    item.partNumberId,
                    item.lotNo,
                    item.qtyKitted
                  );
                  return (
                    <option key={item.id} value={`${item.partNumberId}::${item.lotNo}`}>
                      {pn?.partNo} · {item.lotNo} (Sisa: {rem})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="usg-qty" className="mb-1 block text-xs font-semibold text-slate-700">
                  Qty Dipakai
                </label>
                <input
                  id="usg-qty"
                  type="number"
                  min={1}
                  required
                  value={usageQty}
                  onChange={(e) => setUsageQty(Number(e.target.value))}
                  className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="usg-mch" className="mb-1 block text-xs font-semibold text-slate-700">
                  Mesin SMT (Wajib BR-52)
                </label>
                <select
                  id="usg-mch"
                  value={machineId}
                  onChange={(e) => setMachineId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {lineMachines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={!activeIssue}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1E40AF] text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
            >
              <Cpu className="h-4 w-4" />
              <span>Simpan Pemakaian ke Mesin</span>
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-7">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Riwayat Pemakaian di Mesin ({usages.length})
              </h2>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Waktu (WIB)</th>
                  <th className="px-4 py-3">Part & Lot</th>
                  <th className="px-4 py-3">Mesin</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usages.map((u) => {
                  const pn = master?.partNumbers.find((p) => p.id === u.partNumberId);
                  const mch = master?.machines.find((m) => m.id === u.machineId);
                  return (
                    <tr key={u.id}>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                        {formatJakartaDateTime(u.usedAt)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-mono text-xs font-semibold">{pn?.partNo}</div>
                        <div className="font-mono text-[11px] text-slate-500">{u.lotNo}</div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[#1E40AF]">
                        {mch?.code ?? '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-bold tabular-nums">
                        {u.qty.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'return' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const [partId, lot] = returnPartLot.split('::');
              try {
                await apiClient.returns.create({
                  qrCode: returnQrCode,
                  partNumberId: partId,
                  lotNo: lot,
                  qty: Number(returnQty),
                  toLocationId: returnLocId,
                  reason: returnReason,
                });
                showToast({
                  variant: 'success',
                  title: 'Return Material Berhasil',
                  message: 'Stok gudang bertambah dan histori QR diperbarui.',
                });
                setReturnReason('');
                refresh();
              } catch (err) {
                const ex = err as AppError;
                showToast({ variant: 'error', title: 'Return Gagal', code: ex.code, message: ex.message });
              }
            }}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              Form Return ke Gudang
            </h2>
            <div>
              <label htmlFor="ret-qr" className="mb-1 block text-xs font-semibold text-slate-700">
                QR Kitting Asal (Wajib BR-53)
              </label>
              <input
                id="ret-qr"
                required
                value={returnQrCode}
                onChange={(e) => setReturnQrCode(e.target.value)}
                placeholder="KIT-20261129-0001"
                className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>

            <div>
              <label htmlFor="ret-part" className="mb-1 block text-xs font-semibold text-slate-700">
                Part & Lot
              </label>
              <select
                id="ret-part"
                value={returnPartLot}
                onChange={(e) => setReturnPartLot(e.target.value)}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs"
              >
                {returnKitting?.items.map((item) => {
                  const pn = master?.partNumbers.find((p) => p.id === item.partNumberId);
                  const rem = returnIssue
                    ? getRemainingForLineItem(
                        returnIssue.id,
                        item.partNumberId,
                        item.lotNo,
                        item.qtyKitted
                      )
                    : item.qtyKitted;
                  return (
                    <option key={item.id} value={`${item.partNumberId}::${item.lotNo}`}>
                      {pn?.partNo} · {item.lotNo} (Sisa bisa return: {rem})
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ret-qty" className="mb-1 block text-xs font-semibold text-slate-700">
                  Qty Return
                </label>
                <input
                  id="ret-qty"
                  type="number"
                  min={1}
                  required
                  value={returnQty}
                  onChange={(e) => setReturnQty(Number(e.target.value))}
                  className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="ret-loc" className="mb-1 block text-xs font-semibold text-slate-700">
                  Lokasi Gudang Tujuan
                </label>
                <select
                  id="ret-loc"
                  value={returnLocId}
                  onChange={(e) => setReturnLocId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {warehouseLocs.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="ret-reason" className="mb-1 block text-xs font-semibold text-slate-700">
                Alasan Return (Wajib BR-53)
              </label>
              <input
                id="ret-reason"
                required
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Sisa reel setelah Work Order selesai"
                className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>

            <button
              type="submit"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#6D28D9] text-sm font-semibold text-white hover:bg-violet-800"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Proses Return ke Gudang</span>
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-7">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Riwayat Return ke Gudang ({returns.length})
              </h2>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Part & Lot</th>
                  <th className="px-4 py-3">Gudang</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3">Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {returns.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      Belum ada transaksi return material.
                    </td>
                  </tr>
                ) : (
                  returns.map((r) => {
                    const pn = master?.partNumbers.find((p) => p.id === r.partNumberId);
                    const loc = master?.locations.find((l) => l.id === r.toLocationId);
                    return (
                      <tr key={r.id}>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                          {formatJakartaDateTime(r.returnedAt)}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold">
                          {pn?.partNo} · {r.lotNo}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs">{loc?.code}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-bold tabular-nums text-[#15803D]">
                          +{r.qty.toLocaleString('id-ID')}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">{r.reason}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
