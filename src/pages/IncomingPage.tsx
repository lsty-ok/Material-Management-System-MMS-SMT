import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowDownToLine } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/api/client';
import { AppError } from '../lib/api/errors';
import { formatJakartaDateTime } from '../lib/api/rules';
import { useToast } from '../components/ToastProvider';

const incomingSchema = z.object({
  supplierId: z.string().min(1, 'Supplier wajib dipilih'),
  partNumberId: z.string().min(1, 'Part Number wajib dipilih'),
  lotNo: z.string().min(1, 'Nomor Lot / Batch wajib diisi'),
  qty: z.number().positive('Qty harus lebih dari 0'),
  locationId: z.string().min(1, 'Lokasi simpan wajib dipilih'),
  serialNosText: z.string().optional(),
});

type IncomingFormValues = z.infer<typeof incomingSchema>;

export function IncomingPage() {
  const { can } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [submitting, setSubmitting] = useState(false);

  const { data: master } = useQuery({
    queryKey: ['master-data'],
    queryFn: () => apiClient.master.listAll(),
  });

  const { data: incomingList = [] } = useQuery({
    queryKey: ['incoming-list'],
    queryFn: () => apiClient.incoming.list(),
  });

  const warehouseLocs = master?.locations.filter((l) => l.type === 'WAREHOUSE' && l.isActive) ?? [];
  const activeParts = master?.partNumbers.filter((p) => p.isActive) ?? [];
  const activeSuppliers = master?.suppliers.filter((s) => s.isActive) ?? [];

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<IncomingFormValues>({
    resolver: zodResolver(incomingSchema),
    defaultValues: {
      supplierId: 'sup-yageo',
      partNumberId: 'pn-001',
      lotNo: '',
      qty: 1000,
      locationId: 'loc-wh-a1',
      serialNosText: '',
    },
  });

  const onSubmit = async (values: IncomingFormValues) => {
    setSubmitting(true);
    try {
      const serialNos = values.serialNosText
        ? values.serialNosText
            .split(/[\n,;]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
      const rec = await apiClient.incoming.create({
        supplierId: values.supplierId,
        partNumberId: values.partNumberId,
        lotNo: values.lotNo,
        qty: values.qty,
        locationId: values.locationId,
        serialNos,
      });
      showToast({
        variant: 'success',
        title: 'Incoming Berhasil Dicatat',
        message: `Dokumen ${rec.docNo} menambahkan ${rec.qty.toLocaleString('id-ID')} ke stok.`,
      });
      reset({
        ...values,
        lotNo: '',
        serialNosText: '',
      });
      queryClient.invalidateQueries({ queryKey: ['incoming-list'] });
      queryClient.invalidateQueries({ queryKey: ['stock-overview'] });
      queryClient.invalidateQueries({ queryKey: ['stock-by-location'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    } catch (err) {
      const e = err as AppError;
      showToast({ variant: 'error', title: 'Gagal Input Incoming', code: e.code, message: e.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Incoming Material</h1>
        <p className="mt-1 text-sm text-slate-600">
          Catat penerimaan material dari supplier ke lokasi gudang (otomatis memperbarui stok & movement).
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {can('incoming:write') && (
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              Form Penerimaan Material
            </h2>

            <div>
              <label htmlFor="inc-sup" className="mb-1 block text-xs font-semibold text-slate-700">
                Supplier
              </label>
              <select
                id="inc-sup"
                {...register('supplierId')}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {activeSuppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inc-pn" className="mb-1 block text-xs font-semibold text-slate-700">
                Part Number
              </label>
              <select
                id="inc-pn"
                {...register('partNumberId')}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {activeParts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.partNo} — {p.description}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="inc-lot" className="mb-1 block text-xs font-semibold text-slate-700">
                  Nomor Lot / Batch
                </label>
                <input
                  id="inc-lot"
                  {...register('lotNo')}
                  placeholder="LOT-2612-A1"
                  className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
                {errors.lotNo && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.lotNo.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="inc-qty" className="mb-1 block text-xs font-semibold text-slate-700">
                  Qty Masuk
                </label>
                <input
                  id="inc-qty"
                  type="number"
                  step="any"
                  {...register('qty', { valueAsNumber: true })}
                  className="h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
                {errors.qty && (
                  <p className="mt-1 text-xs text-[#DC2626]">{errors.qty.message}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="inc-loc" className="mb-1 block text-xs font-semibold text-slate-700">
                Lokasi Simpan (Warehouse)
              </label>
              <select
                id="inc-loc"
                {...register('locationId')}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {warehouseLocs.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code} — {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inc-serial" className="mb-1 block text-xs font-semibold text-slate-700">
                Serial Number (Opsional, pisahkan koma/baris)
              </label>
              <textarea
                id="inc-serial"
                rows={2}
                {...register('serialNosText')}
                placeholder="SN-2612-001, SN-2612-002"
                className="w-full rounded-lg border border-slate-300 p-2.5 font-mono text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-50"
            >
              <ArrowDownToLine className="h-4 w-4" />
              <span>{submitting ? 'Menyimpan...' : 'Simpan Incoming & Put-Away'}</span>
            </button>
          </form>
        )}

        <div className={`rounded-xl border border-slate-200 bg-white ${can('incoming:write') ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Riwayat Penerimaan Material ({incomingList.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">No Dokumen</th>
                  <th className="px-4 py-3">Part Number</th>
                  <th className="px-4 py-3">Lot</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3">Lokasi</th>
                  <th className="px-4 py-3">Waktu Terima</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {incomingList.map((inc) => {
                  const pn = master?.partNumbers.find((p) => p.id === inc.partNumberId);
                  const loc = master?.locations.find((l) => l.id === inc.locationId);
                  const sup = master?.suppliers.find((s) => s.id === inc.supplierId);
                  return (
                    <tr key={inc.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-[#1E40AF]">{inc.docNo}</div>
                        <div className="text-xs text-slate-500">{sup?.name ?? '-'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                        {pn?.partNo ?? inc.partNumberId}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{inc.lotNo}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums text-[#15803D]">
                        +{inc.qty.toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{loc?.code ?? '-'}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">
                        {formatJakartaDateTime(inc.receivedAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
