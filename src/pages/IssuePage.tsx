import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { apiClient } from '../lib/api/client';
import { AppError } from '../lib/api/errors';
import { formatJakartaDateTime } from '../lib/api/rules';
import { playScanFeedback, ScanInput } from '../components/ScanInput';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';

export function IssuePage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [scanCode, setScanCode] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [lookupData, setLookupData] = useState<Awaited<
    ReturnType<typeof apiClient.qr.lookup>
  > | null>(null);
  const [targetLineId, setTargetLineId] = useState('loc-smt-01');
  const [busy, setBusy] = useState(false);

  const { data: master } = useQuery({
    queryKey: ['master-data'],
    queryFn: () => apiClient.master.listAll(),
  });

  const { data: issues = [] } = useQuery({
    queryKey: ['issues'],
    queryFn: () => apiClient.issues.list(),
  });

  const { data: qrLabels = [] } = useQuery({
    queryKey: ['qr-labels'],
    queryFn: () => apiClient.kittings.qrLabels(),
  });

  const { data: kittings = [] } = useQuery({
    queryKey: ['kittings'],
    queryFn: () => apiClient.kittings.list(),
  });

  const readyQrs = useMemo(() => {
    return qrLabels.filter((q) => {
      const k = kittings.find((kit) => kit.id === q.kittingId);
      return q.status === 'ACTIVE' && k?.status === 'KITTED';
    });
  }, [qrLabels, kittings]);

  const linesOnly = master?.locations.filter((l) => l.type === 'LINE' && l.isActive) ?? [];

  const handleLookup = async (code: string) => {
    setScanError(null);
    if (!code.trim()) {
      playScanFeedback(false);
      setLookupData(null);
      setScanError('[ISSUE_WITHOUT_QR] Scan atau masukkan QR Code kitting terlebih dahulu.');
      return;
    }
    try {
      const res = await apiClient.qr.lookup(code);
      playScanFeedback(true);
      setLookupData(res);
      if (res.line) {
        setTargetLineId(res.line.id);
      }
    } catch (err) {
      const e = err as AppError;
      playScanFeedback(false);
      setLookupData(null);
      setScanError(`[${e.code}] ${e.message}`);
    }
  };

  const handleIssue = async () => {
    setScanError(null);
    setBusy(true);
    try {
      const issued = await apiClient.issues.create({
        qrCode: scanCode,
        lineId: targetLineId,
      });
      playScanFeedback(true);
      showToast({
        variant: 'success',
        title: 'Material Berhasil Di-Issue ke Line',
        message: `${issued.issueNo} · QR ${issued.qrCode} kini berstatus USED.`,
      });
      setScanCode('');
      setLookupData(null);
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      queryClient.invalidateQueries({ queryKey: ['kittings'] });
      queryClient.invalidateQueries({ queryKey: ['qr-labels'] });
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    } catch (err) {
      const e = err as AppError;
      playScanFeedback(false);
      setScanError(`[${e.code}] ${e.message}`);
      showToast({
        variant: 'error',
        title: 'Issue Ditolak Sistem',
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
          Issue Material ke Line (Scan QR)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Scan QR Code kitting untuk mengirim material ke line SMT. Sistem menolak issue tanpa QR atau kitting belum KITTED.
        </p>
      </div>

      {/* Scan Panel */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <ScanInput
          label="Scan QR Code Kitting"
          value={scanCode}
          onChange={setScanCode}
          onScanSubmit={handleLookup}
          submitLabel="Cek QR"
          error={scanError}
        />

        {readyQrs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold">QR Siap Issue:</span>
            {readyQrs.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setScanCode(q.qrCode);
                  handleLookup(q.qrCode);
                }}
                className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono font-semibold text-[#1E40AF] hover:bg-blue-100"
              >
                {q.qrCode}
              </button>
            ))}
          </div>
        )}

        {lookupData && lookupData.kitting && (
          <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {lookupData.qr.qrCode}
                  </span>
                  <StatusBadge status={lookupData.qr.status} />
                  <StatusBadge status={lookupData.kitting.status} />
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Kitting: {lookupData.kitting.kittingNo} · PR: {lookupData.pr?.prNo ?? '-'} · Model:{' '}
                  {lookupData.model?.code ?? '-'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="issue-line-select" className="text-xs font-semibold text-slate-700">
                  Tujuan Line:
                </label>
                <select
                  id="issue-line-select"
                  value={targetLineId}
                  onChange={(e) => setTargetLineId(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold"
                >
                  {linesOnly.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Part Number</th>
                    <th className="px-3 py-2">Lot</th>
                    <th className="px-3 py-2 text-right">Qty Kitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lookupData.kitting.items.map((item) => {
                    const pn = master?.partNumbers.find((p) => p.id === item.partNumberId);
                    return (
                      <tr key={item.id}>
                        <td className="px-3 py-2 font-mono font-semibold">{pn?.partNo}</td>
                        <td className="px-3 py-2 font-mono">{item.lotNo}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold tabular-nums">
                          {item.qtyKitted.toLocaleString('id-ID')} {item.uom}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={busy}
                onClick={handleIssue}
                className="inline-flex h-12 items-center gap-2 rounded-lg bg-[#15803D] px-6 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>Konfirmasi Issue ke Line</span>
              </button>
            </div>
          </div>
        )}

        {!lookupData && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={handleIssue}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Issue Langsung dengan Kode di Atas</span>
            </button>
          </div>
        )}
      </section>

      {/* Daftar Issue */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Riwayat Issue ke Line ({issues.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">No Issue</th>
                <th className="px-4 py-3">QR Code</th>
                <th className="px-4 py-3">Line Tujuan</th>
                <th className="px-4 py-3">Waktu Issue</th>
                <th className="px-4 py-3">Waktu Terima Line</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Trace</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {issues.map((iss) => {
                const line = master?.locations.find((l) => l.id === iss.lineId);
                return (
                  <tr key={iss.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">
                      {iss.issueNo}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1E40AF]">
                      {iss.qrCode}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{line?.code ?? '-'}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {formatJakartaDateTime(iss.issuedAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {formatJakartaDateTime(iss.receivedAt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={iss.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/traceability?q=${encodeURIComponent(iss.qrCode)}`}
                        className="text-xs font-semibold text-[#1E40AF] hover:underline"
                      >
                        Lacak QR
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
