import React, { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { Download, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { apiClient } from '../lib/api/client';
import { AppError } from '../lib/api/errors';
import { LocationType } from '../types/mms';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';

type MasterTab = 'parts' | 'materials' | 'suppliers' | 'locations' | 'machines' | 'models';

export function MasterDataPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<MasterTab>('parts');
  const [search, setSearch] = useState('');
  const [selectedModelId, setSelectedModelId] = useState<string>('mod-ctrl-x1');

  // Forms state
  const [partForm, setPartForm] = useState({
    id: '',
    partNo: '',
    materialId: 'mat-001',
    description: '',
    minStock: 500,
    isSerialized: false,
  });
  const [materialForm, setMaterialForm] = useState({
    id: '',
    code: '',
    name: '',
    categoryId: 'cat-res',
    supplierId: 'sup-yageo',
    uom: 'PCS',
  });
  const [supplierForm, setSupplierForm] = useState({ id: '', code: '', name: '', contact: '' });
  const [locationForm, setLocationForm] = useState<{
    id: string;
    code: string;
    name: string;
    type: LocationType;
  }>({ id: '', code: '', name: '', type: 'WAREHOUSE' });
  const [machineForm, setMachineForm] = useState({
    id: '',
    code: '',
    name: '',
    lineLocationId: 'loc-smt-01',
  });
  const [modelForm, setModelForm] = useState({ id: '', code: '', name: '' });
  const [bomForm, setBomForm] = useState({
    partNumberId: 'pn-001',
    qtyPer: 1,
    refDesignator: '',
  });

  const { data: master, isLoading } = useQuery({
    queryKey: ['master-data'],
    queryFn: () => apiClient.master.listAll(),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['master-data'] });
    queryClient.invalidateQueries({ queryKey: ['stock-overview'] });
  };

  const filteredParts = useMemo(() => {
    if (!master) return [];
    const q = search.trim().toLowerCase();
    return master.partNumbers.filter(
      (p) =>
        !q ||
        p.partNo.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [master, search]);

  const handleExportExcel = async () => {
    if (!master) return;
    let rows: Record<string, unknown>[] = [];
    if (tab === 'parts') {
      rows = master.partNumbers.map((p) => {
        const mat = master.materials.find((m) => m.id === p.materialId);
        return {
          PartNo: p.partNo,
          MaterialCode: mat?.code ?? '',
          Description: p.description,
          UOM: mat?.uom ?? 'PCS',
          MinStock: p.minStock,
          Serialized: p.isSerialized ? 'YA' : 'TIDAK',
          Aktif: p.isActive ? 'AKTIF' : 'NONAKTIF',
        };
      });
    } else if (tab === 'suppliers') {
      rows = master.suppliers.map((s) => ({ Kode: s.code, Nama: s.name, Kontak: s.contact }));
    } else if (tab === 'locations') {
      rows = master.locations.map((l) => ({ Kode: l.code, Nama: l.name, Tipe: l.type }));
    } else if (tab === 'machines') {
      rows = master.machines.map((m) => ({
        Kode: m.code,
        Nama: m.name,
        Line: master.locations.find((l) => l.id === m.lineLocationId)?.code ?? '',
      }));
    } else if (tab === 'models') {
      rows = master.boms
        .filter((b) => b.modelId === selectedModelId)
        .map((b) => ({
          Model: master.models.find((m) => m.id === b.modelId)?.code ?? '',
          PartNo: master.partNumbers.find((p) => p.id === b.partNumberId)?.partNo ?? '',
          QtyPer: b.qtyPer,
          RefDesignator: b.refDesignator,
        }));
    } else {
      rows = master.materials.map((m) => ({
        Kode: m.code,
        Nama: m.name,
        UOM: m.uom,
      }));
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tab.toUpperCase());
    XLSX.writeFile(wb, `MMS_SMT_${tab}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    await apiClient.master.logExport(`master_${tab}`);
    showToast({ variant: 'success', title: 'Export Excel Berhasil', message: `File .xlsx untuk ${tab} telah diunduh.` });
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);
      const rows = json.map((r) => ({
        partNo: String(r.PartNo ?? r.partNo ?? r.part_no ?? ''),
        materialCode: String(r.MaterialCode ?? r.materialCode ?? ''),
        description: String(r.Description ?? r.description ?? ''),
        minStock: Number(r.MinStock ?? r.minStock ?? 0),
      }));
      const res = await apiClient.master.importPartNumbers(rows);
      showToast({
        variant: 'success',
        title: 'Import Excel Selesai',
        message: `${res.imported} part baru ditambahkan, ${res.updated} part diperbarui.`,
      });
      refresh();
    } catch (err) {
      const ex = err as AppError;
      showToast({ variant: 'error', title: 'Import Gagal', code: ex.code, message: ex.message });
    } finally {
      e.target.value = '';
    }
  };

  if (isLoading || !master) {
    return <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />;
  }

  const linesOnly = master.locations.filter((l) => l.type === 'LINE');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Master Data SMT</h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola Part Number, Material, Supplier, Lokasi, Mesin, Model & BOM (dukungan import/export Excel).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'parts' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportExcel}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-4 w-4" />
                <span>Import Excel</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
        {(
          [
            ['parts', 'Part Number'],
            ['materials', 'Material'],
            ['suppliers', 'Supplier'],
            ['locations', 'Location'],
            ['machines', 'Machine'],
            ['models', 'Model & BOM'],
          ] as Array<[MasterTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
              tab === key
                ? 'bg-[#1E40AF] text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* PART NUMBERS */}
      {tab === 'parts' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.master.upsertPartNumber({
                  id: partForm.id || undefined,
                  partNo: partForm.partNo,
                  materialId: partForm.materialId,
                  description: partForm.description,
                  minStock: Number(partForm.minStock),
                  isSerialized: partForm.isSerialized,
                  isActive: true,
                });
                showToast({ variant: 'success', title: 'Part Number Disimpan' });
                setPartForm({
                  id: '',
                  partNo: '',
                  materialId: master.materials[0]?.id ?? 'mat-001',
                  description: '',
                  minStock: 500,
                  isSerialized: false,
                });
                refresh();
              } catch (err) {
                const ex = err as AppError;
                showToast({ variant: 'error', title: 'Gagal Simpan Part', code: ex.code, message: ex.message });
              }
            }}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              {partForm.id ? 'Ubah Part Number' : 'Tambah Part Number'}
            </h2>
            <div>
              <label htmlFor="pn-no" className="mb-1 block text-xs font-semibold text-slate-700">
                Part Number
              </label>
              <input
                id="pn-no"
                required
                value={partForm.partNo}
                onChange={(e) => setPartForm({ ...partForm, partNo: e.target.value })}
                placeholder="Contoh: RC0402FR-0710KL"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="pn-mat" className="mb-1 block text-xs font-semibold text-slate-700">
                Material Induk
              </label>
              <select
                id="pn-mat"
                value={partForm.materialId}
                onChange={(e) => setPartForm({ ...partForm, materialId: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {master.materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.name} ({m.uom})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pn-desc" className="mb-1 block text-xs font-semibold text-slate-700">
                Deskripsi
              </label>
              <input
                id="pn-desc"
                value={partForm.description}
                onChange={(e) => setPartForm({ ...partForm, description: e.target.value })}
                placeholder="Deskripsi spesifikasi komponen"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pn-min" className="mb-1 block text-xs font-semibold text-slate-700">
                Minimum Stok (Alert Threshold)
              </label>
              <input
                id="pn-min"
                type="number"
                min={0}
                value={partForm.minStock}
                onChange={(e) => setPartForm({ ...partForm, minStock: Number(e.target.value) })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={partForm.isSerialized}
                onChange={(e) => setPartForm({ ...partForm, isSerialized: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300"
              />
              <span>Wajib Tracking Serial Number</span>
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-blue-900"
              >
                <Plus className="h-4 w-4" />
                <span>{partForm.id ? 'Simpan Perubahan' : 'Tambah Part'}</span>
              </button>
              {partForm.id && (
                <button
                  type="button"
                  onClick={() =>
                    setPartForm({
                      id: '',
                      partNo: '',
                      materialId: master.materials[0]?.id ?? 'mat-001',
                      description: '',
                      minStock: 500,
                      isSerialized: false,
                    })
                  }
                  className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
              )}
            </div>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Daftar Part Number ({filteredParts.length})
              </h2>
              <input
                type="search"
                aria-label="Filter Part Number"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari part no atau deskripsi..."
                className="h-9 w-64 rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div className="max-h-[540px] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Part No</th>
                    <th className="px-4 py-3">Deskripsi</th>
                    <th className="px-4 py-3 text-right">Min Stok</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredParts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900">
                        {p.partNo}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{p.description}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                        {p.minStock.toLocaleString('id-ID')}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={p.isActive ? 'ACTIVE' : 'NONAKTIF'} label={p.isActive ? 'AKTIF' : 'NONAKTIF'} />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Ubah ${p.partNo}`}
                            onClick={() =>
                              setPartForm({
                                id: p.id,
                                partNo: p.partNo,
                                materialId: p.materialId,
                                description: p.description,
                                minStock: p.minStock,
                                isSerialized: p.isSerialized,
                              })
                            }
                            className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {p.isActive && (
                            <button
                              type="button"
                              aria-label={`Nonaktifkan ${p.partNo}`}
                              onClick={async () => {
                                await apiClient.master.deactivatePartNumber(p.id);
                                showToast({ variant: 'info', title: `${p.partNo} Dinonaktifkan` });
                                refresh();
                              }}
                              className="rounded p-1.5 text-[#DC2626] hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MATERIALS */}
      {tab === 'materials' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.master.upsertMaterial({
                  id: materialForm.id || undefined,
                  code: materialForm.code,
                  name: materialForm.name,
                  categoryId: materialForm.categoryId,
                  supplierId: materialForm.supplierId,
                  uom: materialForm.uom,
                  isActive: true,
                });
                showToast({ variant: 'success', title: 'Material Disimpan' });
                setMaterialForm({ ...materialForm, id: '', code: '', name: '' });
                refresh();
              } catch (err) {
                const ex = err as AppError;
                showToast({ variant: 'error', title: 'Gagal Simpan', code: ex.code, message: ex.message });
              }
            }}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">Form Material</h2>
            <div>
              <label htmlFor="mat-code" className="mb-1 block text-xs font-semibold text-slate-700">Kode</label>
              <input
                id="mat-code"
                required
                value={materialForm.code}
                onChange={(e) => setMaterialForm({ ...materialForm, code: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="mat-name" className="mb-1 block text-xs font-semibold text-slate-700">Nama Material</label>
              <input
                id="mat-name"
                required
                value={materialForm.name}
                onChange={(e) => setMaterialForm({ ...materialForm, name: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mat-cat" className="mb-1 block text-xs font-semibold text-slate-700">Kategori</label>
                <select
                  id="mat-cat"
                  value={materialForm.categoryId}
                  onChange={(e) => setMaterialForm({ ...materialForm, categoryId: e.target.value })}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                >
                  {master.categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="mat-uom" className="mb-1 block text-xs font-semibold text-slate-700">UOM</label>
                <input
                  id="mat-uom"
                  required
                  value={materialForm.uom}
                  onChange={(e) => setMaterialForm({ ...materialForm, uom: e.target.value })}
                  className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
            </div>
            <button type="submit" className="h-10 w-full rounded-lg bg-[#1E40AF] text-sm font-semibold text-white hover:bg-blue-900">
              Simpan Material
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Material</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">UOM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {master.materials.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{m.code}</td>
                    <td className="px-4 py-2.5 text-xs">{m.name}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">
                      {master.categories.find((c) => c.id === m.categoryId)?.name ?? '-'}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs">{m.uom}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUPPLIERS */}
      {tab === 'suppliers' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.master.upsertSupplier({
                  id: supplierForm.id || undefined,
                  code: supplierForm.code,
                  name: supplierForm.name,
                  contact: supplierForm.contact,
                  isActive: true,
                });
                showToast({ variant: 'success', title: 'Supplier Disimpan' });
                setSupplierForm({ id: '', code: '', name: '', contact: '' });
                refresh();
              } catch (err) {
                const ex = err as AppError;
                showToast({ variant: 'error', title: 'Gagal Simpan', code: ex.code, message: ex.message });
              }
            }}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">Form Supplier</h2>
            <div>
              <label htmlFor="sup-code" className="mb-1 block text-xs font-semibold text-slate-700">Kode Supplier</label>
              <input
                id="sup-code"
                required
                value={supplierForm.code}
                onChange={(e) => setSupplierForm({ ...supplierForm, code: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="sup-name" className="mb-1 block text-xs font-semibold text-slate-700">Nama Supplier</label>
              <input
                id="sup-name"
                required
                value={supplierForm.name}
                onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="sup-contact" className="mb-1 block text-xs font-semibold text-slate-700">Kontak / Email</label>
              <input
                id="sup-contact"
                value={supplierForm.contact}
                onChange={(e) => setSupplierForm({ ...supplierForm, contact: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <button type="submit" className="h-10 w-full rounded-lg bg-[#1E40AF] text-sm font-semibold text-white hover:bg-blue-900">
              Simpan Supplier
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Supplier</th>
                  <th className="px-4 py-3">Kontak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {master.suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{s.code}</td>
                    <td className="px-4 py-2.5 text-sm">{s.name}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">{s.contact}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LOCATIONS */}
      {tab === 'locations' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.master.upsertLocation({
                  id: locationForm.id || undefined,
                  code: locationForm.code,
                  name: locationForm.name,
                  type: locationForm.type,
                  isActive: true,
                });
                showToast({ variant: 'success', title: 'Lokasi Disimpan' });
                setLocationForm({ id: '', code: '', name: '', type: 'WAREHOUSE' });
                refresh();
              } catch (err) {
                const ex = err as AppError;
                showToast({ variant: 'error', title: 'Gagal Simpan', code: ex.code, message: ex.message });
              }
            }}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">Form Lokasi</h2>
            <div>
              <label htmlFor="loc-code" className="mb-1 block text-xs font-semibold text-slate-700">Kode Lokasi</label>
              <input
                id="loc-code"
                required
                value={locationForm.code}
                onChange={(e) => setLocationForm({ ...locationForm, code: e.target.value })}
                placeholder="WH-B1 / SMT-04"
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="loc-name" className="mb-1 block text-xs font-semibold text-slate-700">Nama Lokasi</label>
              <input
                id="loc-name"
                required
                value={locationForm.name}
                onChange={(e) => setLocationForm({ ...locationForm, name: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="loc-type" className="mb-1 block text-xs font-semibold text-slate-700">Tipe</label>
              <select
                id="loc-type"
                value={locationForm.type}
                onChange={(e) => setLocationForm({ ...locationForm, type: e.target.value as LocationType })}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="WAREHOUSE">WAREHOUSE</option>
                <option value="LINE">LINE</option>
                <option value="AREA">AREA</option>
              </select>
            </div>
            <button type="submit" className="h-10 w-full rounded-lg bg-[#1E40AF] text-sm font-semibold text-white hover:bg-blue-900">
              Simpan Lokasi
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama</th>
                  <th className="px-4 py-3">Tipe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {master.locations.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{l.code}</td>
                    <td className="px-4 py-2.5 text-sm">{l.name}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={l.type === 'LINE' ? 'ISSUED' : l.type === 'WAREHOUSE' ? 'RECEIVED' : 'DRAFT'} label={l.type} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MACHINES */}
      {tab === 'machines' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.master.upsertMachine({
                  id: machineForm.id || undefined,
                  code: machineForm.code,
                  name: machineForm.name,
                  lineLocationId: machineForm.lineLocationId,
                  isActive: true,
                });
                showToast({ variant: 'success', title: 'Mesin Disimpan' });
                setMachineForm({ ...machineForm, id: '', code: '', name: '' });
                refresh();
              } catch (err) {
                const ex = err as AppError;
                showToast({ variant: 'error', title: 'Gagal Simpan', code: ex.code, message: ex.message });
              }
            }}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">Form Mesin SMT</h2>
            <div>
              <label htmlFor="mch-code" className="mb-1 block text-xs font-semibold text-slate-700">Kode Mesin</label>
              <input
                id="mch-code"
                required
                value={machineForm.code}
                onChange={(e) => setMachineForm({ ...machineForm, code: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="mch-name" className="mb-1 block text-xs font-semibold text-slate-700">Nama Mesin</label>
              <input
                id="mch-name"
                required
                value={machineForm.name}
                onChange={(e) => setMachineForm({ ...machineForm, name: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="mch-line" className="mb-1 block text-xs font-semibold text-slate-700">Line SMT</label>
              <select
                id="mch-line"
                value={machineForm.lineLocationId}
                onChange={(e) => setMachineForm({ ...machineForm, lineLocationId: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {linesOnly.map((l) => (
                  <option key={l.id} value={l.id}>{l.code} — {l.name}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="h-10 w-full rounded-lg bg-[#1E40AF] text-sm font-semibold text-white hover:bg-blue-900">
              Simpan Mesin
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Kode</th>
                  <th className="px-4 py-3">Nama Mesin</th>
                  <th className="px-4 py-3">Line</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {master.machines.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{m.code}</td>
                    <td className="px-4 py-2.5 text-sm">{m.name}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                      {master.locations.find((l) => l.id === m.lineLocationId)?.code ?? '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODELS & BOM */}
      {tab === 'models' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const created = await apiClient.master.upsertModel({
                    id: modelForm.id || undefined,
                    code: modelForm.code,
                    name: modelForm.name,
                    isActive: true,
                  });
                  showToast({ variant: 'success', title: 'Model Disimpan' });
                  setModelForm({ id: '', code: '', name: '' });
                  setSelectedModelId(created.id);
                  refresh();
                } catch (err) {
                  const ex = err as AppError;
                  showToast({ variant: 'error', title: 'Gagal Simpan Model', code: ex.code, message: ex.message });
                }
              }}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
            >
              <h2 className="font-display text-base font-bold text-slate-900">Tambah Model Produk</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mod-code" className="mb-1 block text-xs font-semibold text-slate-700">Kode Model</label>
                  <input
                    id="mod-code"
                    required
                    value={modelForm.code}
                    onChange={(e) => setModelForm({ ...modelForm, code: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="mod-name" className="mb-1 block text-xs font-semibold text-slate-700">Nama Model</label>
                  <input
                    id="mod-name"
                    required
                    value={modelForm.name}
                    onChange={(e) => setModelForm({ ...modelForm, name: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>
              <button type="submit" className="h-10 w-full rounded-lg bg-[#1E40AF] text-sm font-semibold text-white hover:bg-blue-900">
                Tambah Model
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiClient.master.upsertBomItem({
                    modelId: selectedModelId,
                    partNumberId: bomForm.partNumberId,
                    qtyPer: Number(bomForm.qtyPer),
                    refDesignator: bomForm.refDesignator,
                  });
                  showToast({ variant: 'success', title: 'Item BOM Ditambahkan' });
                  setBomForm({ ...bomForm, refDesignator: '' });
                  refresh();
                } catch (err) {
                  const ex = err as AppError;
                  showToast({ variant: 'error', title: 'Gagal Tambah BOM', code: ex.code, message: ex.message });
                }
              }}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
            >
              <h2 className="font-display text-base font-bold text-slate-900">Tambah Komponen ke BOM</h2>
              <div>
                <label htmlFor="bom-pn" className="mb-1 block text-xs font-semibold text-slate-700">Part Number</label>
                <select
                  id="bom-pn"
                  value={bomForm.partNumberId}
                  onChange={(e) => setBomForm({ ...bomForm, partNumberId: e.target.value })}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {master.partNumbers.filter((p) => p.isActive).map((p) => (
                    <option key={p.id} value={p.id}>{p.partNo} — {p.description}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bom-qty" className="mb-1 block text-xs font-semibold text-slate-700">Qty per PCB</label>
                  <input
                    id="bom-qty"
                    type="number"
                    min={1}
                    required
                    value={bomForm.qtyPer}
                    onChange={(e) => setBomForm({ ...bomForm, qtyPer: Number(e.target.value) })}
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="bom-ref" className="mb-1 block text-xs font-semibold text-slate-700">Ref Designator</label>
                  <input
                    id="bom-ref"
                    value={bomForm.refDesignator}
                    onChange={(e) => setBomForm({ ...bomForm, refDesignator: e.target.value })}
                    placeholder="R1-R8"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                  />
                </div>
              </div>
              <button type="submit" className="h-10 w-full rounded-lg bg-[#15803D] text-sm font-semibold text-white hover:bg-emerald-800">
                Tambah ke BOM Model
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
              <h2 className="font-display text-base font-bold text-slate-900">Bill of Materials (BOM)</h2>
              <select
                aria-label="Pilih Model untuk melihat BOM"
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800"
              >
                {master.models.map((m) => (
                  <option key={m.id} value={m.id}>{m.code} — {m.name}</option>
                ))}
              </select>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Part No</th>
                  <th className="px-4 py-3">Ref Designator</th>
                  <th className="px-4 py-3 text-right">Qty / Board</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {master.boms
                  .filter((b) => b.modelId === selectedModelId)
                  .map((b) => {
                    const pn = master.partNumbers.find((p) => p.id === b.partNumberId);
                    return (
                      <tr key={b.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-mono text-xs font-semibold">{pn?.partNo ?? b.partNumberId}</div>
                          <div className="text-xs text-slate-500">{pn?.description}</div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs">{b.refDesignator || '-'}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">
                          {b.qtyPer}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            aria-label={`Hapus BOM ${pn?.partNo}`}
                            onClick={async () => {
                              await apiClient.master.deleteBomItem(b.id);
                              showToast({ variant: 'info', title: 'Item BOM Dihapus' });
                              refresh();
                            }}
                            className="rounded p-1.5 text-[#DC2626] hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
    </div>
  );
}
