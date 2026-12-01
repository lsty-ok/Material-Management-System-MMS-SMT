import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  // DESIGN.md §3
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  SUBMITTED: 'bg-blue-50 text-[#1E40AF] border-blue-200',
  KITTING: 'bg-blue-50 text-[#1E40AF] border-blue-200',
  KITTED: 'bg-orange-50 text-[#EA580C] border-orange-200',
  ISSUED: 'bg-orange-50 text-[#EA580C] border-orange-200',
  ACTIVE: 'bg-blue-50 text-[#1E40AF] border-blue-200',
  USED: 'bg-violet-50 text-[#6D28D9] border-violet-200',
  RECEIVED: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  CLOSED: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  IN_STOCK: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  VOID: 'bg-red-50 text-[#DC2626] border-red-200',
  CANCELLED: 'bg-red-50 text-[#DC2626] border-red-200',
  SHORTAGE: 'bg-red-50 text-[#DC2626] border-red-200',
  CRITICAL: 'bg-red-50 text-[#DC2626] border-red-200',
  WARNING: 'bg-orange-50 text-[#EA580C] border-orange-200',
  INFO: 'bg-blue-50 text-[#1E40AF] border-blue-200',
  NONAKTIF: 'bg-slate-100 text-slate-500 border-slate-200',
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const key = status.toUpperCase();
  const cls = STATUS_STYLES[key] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tracking-tight ${cls}`}
    >
      {label ?? status}
    </span>
  );
}
