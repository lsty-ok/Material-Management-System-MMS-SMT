import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowDownToLine, Boxes, Cpu, GitBranch, PackageCheck, QrCode, RotateCcw, Send } from 'lucide-react';
import { apiClient } from '../lib/api/client';
import { AppError } from '../lib/api/errors';
import { formatJakartaDateTime } from '../lib/api/rules';
import { TraceTimelineResult } from '../lib/api/services';
import { ScanInput } from '../components/ScanInput';
import { StatusBadge } from '../components/StatusBadge';

type TraceMode = 'QR' | 'LOT' | 'PART' | 'SERIAL';

const EVENT_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  INCOMING: ArrowDownToLine,
  STOCK: Boxes,
  KITTING: QrCode,
  ISSUE: Send,
  LINE: PackageCheck,
  MACHINE: Cpu,
  USAGE: Cpu,
  RETURN: RotateCcw,
};

export function TraceabilityPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? 'KIT-20261129-0001';

  const [mode, setMode] = useState<TraceMode>('QR');
  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<TraceTimelineResult | null>(null);
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const runTrace = useCallback(
    async (searchText: string, searchMode: TraceMode) => {
      const clean = searchText.trim();
      if (!clean) {
        setError('Masukkan kata kunci pencarian traceability.');
        return;
      }
      setLoading(true);
      setError(null);
      setStageFilter('ALL');
      try {
        let res: TraceTimelineResult;
        if (searchMode === 'QR') {
          res = await apiClient.traceability.byQr(clean);
        } else if (searchMode === 'LOT') {
          res = await apiClient.traceability.byLot(clean);
        } else if (searchMode === 'PART') {
          res = await apiClient.traceability.byPart(clean);
        } else {
          res = await apiClient.traceability.bySerial(clean);
        }
        setResult(res);
      } catch (err) {
        const e = err as AppError;
        setResult(null);
        setError(`[${e.code}] ${e.message}`);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam) {
      const upper = qParam.trim().toUpperCase();
      const detectedMode: TraceMode = upper.startsWith('KIT-')
        ? 'QR'
        : upper.startsWith('LOT-')
        ? 'LOT'
        : upper.startsWith('SN-')
        ? 'SERIAL'
        : 'PART';
      setMode(detectedMode);
      setQuery(qParam);
      runTrace(qParam, detectedMode);
    } else {
      runTrace('KIT-20261129-0001', 'QR');
    }
  }, [searchParams, runTrace]);

  const handleSearch = (val: string) => {
    setSearchParams(val ? { q: val } : {});
    runTrace(val, mode);
  };

  const stageCounts = result
    ? (['INCOMING', 'KITTING', 'ISSUE', 'LINE', 'MACHINE', 'RETURN'] as const).map((st) => ({
        stage: st,
        count: result.events.filter((e) => e.event === st).length,
      }))
    : [];

  const visibleEvents =
    result?.events.filter((ev) => stageFilter === 'ALL' || ev.event === stageFilter) ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Traceability Material SMT
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Lacak riwayat lengkap material dari Incoming, Stock, Kitting QR, Issue, Line, hingga pemasangan di Mesin atau Return.
        </p>
      </div>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['QR', 'Berdasarkan QR Code'],
              ['LOT', 'Berdasarkan Lot / Batch'],
              ['PART', 'Berdasarkan Part Number'],
              ['SERIAL', 'Berdasarkan Serial Number'],
            ] as Array<[TraceMode, string]>
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                mode === m
                  ? 'bg-[#1E40AF] text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <ScanInput
          label={`Cari Traceability (${mode})`}
          placeholder={
            mode === 'QR'
              ? 'Scan/ketik QR (misal: KIT-20261129-0001)'
              : mode === 'LOT'
              ? 'Ketik nomor Lot (misal: LOT-Y2610-A)'
              : mode === 'PART'
              ? 'Ketik Part Number (misal: RC0402FR-0710KL)'
              : 'Ketik Serial Number (misal: SN-STM32-2611-0001)'
          }
          value={query}
          onChange={setQuery}
          onScanSubmit={handleSearch}
          submitLabel="Lacak Riwayat"
          error={error}
        />

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-semibold">Contoh Cepat:</span>
          {[
            { label: 'KIT-20261129-0001', mode: 'QR' as TraceMode },
            { label: 'KIT-20261130-0002', mode: 'QR' as TraceMode },
            { label: 'LOT-Y2610-A', mode: 'LOT' as TraceMode },
            { label: 'RC0402FR-0710KL', mode: 'PART' as TraceMode },
            { label: 'SN-STM32-2611-0001', mode: 'SERIAL' as TraceMode },
          ].map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => {
                setMode(ex.mode);
                setQuery(ex.label);
                runTrace(ex.label, ex.mode);
              }}
              className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-100"
            >
              {ex.label}
            </button>
          ))}
        </div>
      </section>

      {loading && (
        <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
      )}

      {!loading && result && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Summary Sidebar */}
          <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <GitBranch className="h-5 w-5 text-[#1E40AF]" />
              <div>
                <h2 className="font-mono text-base font-bold text-slate-900">{result.query}</h2>
                <p className="text-xs text-slate-500">
                  Mode: {result.mode} · {result.events.length} titik jejak tercatat
                </p>
              </div>
            </div>

            {result.qrLabel && (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Status QR</span>
                  <StatusBadge status={result.qrLabel.status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">No Kitting</span>
                  <span className="font-mono font-semibold">{result.kitting?.kittingNo ?? '-'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Status Kitting</span>
                  {result.kitting && <StatusBadge status={result.kitting.status} />}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">No PR</span>
                  <span className="font-mono font-semibold">{result.pr?.prNo ?? '-'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">No Issue</span>
                  <span className="font-mono font-semibold">{result.issue?.issueNo ?? '-'}</span>
                </div>
              </div>
            )}
          </aside>

          {/* Vertical Timeline */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                Timeline Vertikal Pergerakan Material
              </h2>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setStageFilter('ALL')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    stageFilter === 'ALL'
                      ? 'bg-[#1E40AF] text-white'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Semua ({result.events.length})
                </button>
                {stageCounts
                  .filter((s) => s.count > 0)
                  .map((s) => (
                    <button
                      key={s.stage}
                      type="button"
                      onClick={() => setStageFilter(s.stage)}
                      className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold ${
                        stageFilter === s.stage
                          ? 'bg-[#1E40AF] text-white'
                          : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {s.stage} ({s.count})
                    </button>
                  ))}
              </div>
            </div>

            {visibleEvents.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                Belum ada event timeline tercatat.
              </p>
            ) : (
              <ol className="relative space-y-4 border-l-2 border-slate-200 pl-6">
                {visibleEvents.map((ev) => {
                  const Icon = EVENT_ICON[ev.event] ?? GitBranch;
                  return (
                    <li key={ev.id} className="relative">
                      <span className="absolute -left-[35px] flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-[#1E40AF]">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <StatusBadge status={ev.event} />
                            {ev.partNo && (
                              <span className="font-mono text-xs font-bold text-slate-900">
                                {ev.partNo}
                              </span>
                            )}
                            {ev.lotNo && (
                              <span className="font-mono text-xs text-slate-600">
                                Lot: {ev.lotNo}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-slate-500">
                            {formatJakartaDateTime(ev.eventAt)}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                          {ev.qty !== undefined && ev.qty !== null && (
                            <span>
                              Qty:{' '}
                              <strong className="font-mono tabular-nums text-slate-900">
                                {ev.qty.toLocaleString('id-ID')}
                              </strong>
                            </span>
                          )}
                          {ev.locationCode && (
                            <span>
                              Lokasi: <strong className="font-mono">{ev.locationCode}</strong> (
                              {ev.locationName})
                            </span>
                          )}
                          {ev.machineCode && (
                            <span>
                              Mesin:{' '}
                              <strong className="font-mono text-[#1E40AF]">
                                {ev.machineCode}
                              </strong>{' '}
                              ({ev.machineName})
                            </span>
                          )}
                          {ev.userName && (
                            <span>
                              User: <strong>{ev.userName}</strong>
                            </span>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
