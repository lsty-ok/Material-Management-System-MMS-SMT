import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowRight, Boxes, ClipboardList, QrCode, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/api/client';
import { formatJakartaDateTime } from '../lib/api/rules';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';

export function DashboardPage() {
  const { can } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const { data: summary, isLoading } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiClient.dashboard.summary(),
  });

  const { data: alerts = [] } = useQuery({
    queryKey: ['alerts'],
    queryFn: () => apiClient.alerts.list(),
  });

  const handleResolveAlert = async (id: string) => {
    await apiClient.alerts.resolve(id);
    showToast({ variant: 'success', title: 'Alert Diselesaikan' });
    queryClient.invalidateQueries({ queryKey: ['alerts'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
  };

  if (isLoading || !summary) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Dashboard Operasional SMT
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Ringkasan stok gudang, status kitting QR, pemakaian line, dan peringatan shortage.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {can('kitting:write') && (
            <Link
              to="/kitting"
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-blue-900"
            >
              <QrCode className="h-4 w-4" />
              <span>Proses Kitting & QR</span>
            </Link>
          )}
          {can('issue:receive') && !can('kitting:write') && (
            <Link
              to="/line-ops"
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-blue-900"
            >
              <Send className="h-4 w-4" />
              <span>Scan Terima / Usage Line</span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Stok On-Hand</span>
            <Boxes className="h-4 w-4 text-[#1E40AF]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {summary.totalOnHand.toLocaleString('id-ID')}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.totalParts} Part Number aktif
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Alert Shortage / Low Stock</span>
            <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#DC2626]">
            {summary.shortageCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Part di bawah batas minimum stok
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Production Request Aktif</span>
            <ClipboardList className="h-4 w-4 text-[#EA580C]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900">
            {summary.openPrCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.kittedReadyCount} kitting siap di-issue
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Issue ke Line</span>
            <Send className="h-4 w-4 text-[#15803D]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#15803D]">
            {summary.issuedTodayCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            100% terhubung QR traceability
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Pemakaian Material per Line
              </h2>
              <p className="text-xs text-slate-500">Total qty backflush / usage per jalur SMT</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.usageByLine} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="lineCode" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip
                  formatter={(value) => [Number(value ?? 0).toLocaleString('id-ID'), 'Qty Terpakai']}
                />
                <Bar dataKey="totalQty" fill="#1E40AF" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Distribusi Aging Inventory
              </h2>
              <p className="text-xs text-slate-500">Umur stok berdasarkan tanggal penerimaan (FIFO)</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.agingBuckets} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="bucket" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip
                  formatter={(value) => [Number(value ?? 0).toLocaleString('id-ID'), 'Qty On-Hand']}
                />
                <Bar dataKey="qty" fill="#6D28D9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Bottom Tables: Shortage Alerts + Recent Movements */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Daftar Peringatan Shortage
              </h2>
              <p className="text-xs text-slate-500">Part dengan stok on-hand di bawah minimum</p>
            </div>
            {can('incoming:write') && (
              <Link
                to="/incoming"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] hover:underline"
              >
                <span>Input Incoming</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Part Number</th>
                  <th className="px-4 py-3 text-right">On-Hand</th>
                  <th className="px-4 py-3 text-right">Min Stok</th>
                  <th className="px-4 py-3">Status</th>
                  {can('alerts:resolve') && <th className="px-4 py-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.shortageItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      Semua stok part aman di atas minimum stok.
                    </td>
                  </tr>
                ) : (
                  summary.shortageItems.map((item) => {
                    const openAlert = alerts.find(
                      (a) => a.partNumberId === item.partNumberId && !a.isResolved
                    );
                    return (
                      <tr key={item.partNumberId} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-semibold text-slate-900">
                            {item.partNo}
                          </div>
                          <div className="text-xs text-slate-500">{item.description}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#DC2626]">
                          {item.qtyOnHand.toLocaleString('id-ID')} {item.uom}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-600">
                          {item.minStock.toLocaleString('id-ID')} {item.uom}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status="SHORTAGE" />
                        </td>
                        {can('alerts:resolve') && (
                          <td className="px-4 py-3 text-right">
                            {openAlert ? (
                              <button
                                type="button"
                                onClick={() => handleResolveAlert(openAlert.id)}
                                className="rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                Tandai Selesai
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Tertangani</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Aktivitas Pergerakan Terbaru
              </h2>
              <p className="text-xs text-slate-500">Mutasi stok real-time (Incoming, Kitting, Issue, Usage)</p>
            </div>
            <Link
              to="/traceability"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] hover:underline"
            >
              <span>Traceability</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {summary.recentEvents.map((ev) => (
              <div key={ev.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={ev.type} />
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {ev.partNo}
                    </span>
                    {ev.qrCode && (
                      <Link
                        to={`/traceability?q=${encodeURIComponent(ev.qrCode)}`}
                        className="font-mono text-xs text-[#1E40AF] hover:underline"
                      >
                        {ev.qrCode}
                      </Link>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Lokasi: {ev.locationName} · Oleh: {ev.userName} · {formatJakartaDateTime(ev.createdAt)}
                  </p>
                </div>
                <div className="shrink-0 font-mono text-sm font-bold tabular-nums text-slate-900">
                  {ev.qty > 0 ? `+${ev.qty.toLocaleString('id-ID')}` : ev.qty.toLocaleString('id-ID')}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
