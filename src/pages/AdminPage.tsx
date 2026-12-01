import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/api/client';
import { AppError } from '../lib/api/errors';
import { formatJakartaDateTime } from '../lib/api/rules';
import { RoleCode } from '../types/mms';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/ToastProvider';

type AdminTab = 'audit' | 'users' | 'roles';

export function AdminPage() {
  const { can } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<AdminTab>(can('admin:users') ? 'users' : 'audit');
  const [auditFilter, setAuditFilter] = useState('');
  const [userForm, setUserForm] = useState<{
    id?: string;
    username: string;
    fullName: string;
    email: string;
    roleCode: RoleCode;
    assignedLineId: string;
  }>({
    username: '',
    fullName: '',
    email: '',
    roleCode: 'WAREHOUSE',
    assignedLineId: 'loc-smt-01',
  });

  const { data: master } = useQuery({
    queryKey: ['master-data'],
    queryFn: () => apiClient.master.listAll(),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiClient.admin.users(),
    enabled: can('admin:users'),
  });

  const { data: roles = [] } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: () => apiClient.admin.roles(),
    enabled: can('admin:users'),
  });

  const { data: audits = [] } = useQuery({
    queryKey: ['audit-trails'],
    queryFn: () => apiClient.admin.auditTrails(),
    enabled: can('admin:audit'),
  });

  const filteredAudits = useMemo(() => {
    const q = auditFilter.trim().toLowerCase();
    return audits.filter(
      (a) =>
        !q ||
        a.action.toLowerCase().includes(q) ||
        a.entity.toLowerCase().includes(q) ||
        a.username.toLowerCase().includes(q)
    );
  }, [audits, auditFilter]);

  const linesOnly = master?.locations.filter((l) => l.type === 'LINE') ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Administrasi & Audit Trail
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Pengelolaan user, hak akses role (RBAC), dan audit trail otomatis append-only untuk setiap mutasi data.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
        {can('admin:users') && (
          <>
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                tab === 'users' ? 'bg-[#1E40AF] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Manajemen User
            </button>
            <button
              type="button"
              onClick={() => setTab('roles')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                tab === 'roles' ? 'bg-[#1E40AF] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Role & Hak Akses
            </button>
          </>
        )}
        {can('admin:audit') && (
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${
              tab === 'audit' ? 'bg-[#1E40AF] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Audit Trail ({audits.length})
          </button>
        )}
      </div>

      {tab === 'users' && can('admin:users') && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await apiClient.admin.upsertUser({
                  id: userForm.id,
                  username: userForm.username,
                  fullName: userForm.fullName,
                  email: userForm.email,
                  roleCode: userForm.roleCode,
                  assignedLineId: userForm.roleCode === 'LINE' ? userForm.assignedLineId : null,
                });
                showToast({ variant: 'success', title: 'Data User Disimpan' });
                setUserForm({
                  username: '',
                  fullName: '',
                  email: '',
                  roleCode: 'WAREHOUSE',
                  assignedLineId: 'loc-smt-01',
                });
                queryClient.invalidateQueries({ queryKey: ['admin-users'] });
                queryClient.invalidateQueries({ queryKey: ['audit-trails'] });
              } catch (err) {
                const ex = err as AppError;
                showToast({ variant: 'error', title: 'Gagal Simpan User', code: ex.code, message: ex.message });
              }
            }}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">Tambah / Ubah User</h2>
            <div>
              <label htmlFor="usr-username" className="mb-1 block text-xs font-semibold text-slate-700">Username</label>
              <input
                id="usr-username"
                required
                value={userForm.username}
                onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="usr-fullname" className="mb-1 block text-xs font-semibold text-slate-700">Nama Lengkap</label>
              <input
                id="usr-fullname"
                required
                value={userForm.fullName}
                onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="usr-email" className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
              <input
                id="usr-email"
                type="email"
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="usr-role" className="mb-1 block text-xs font-semibold text-slate-700">Role</label>
              <select
                id="usr-role"
                value={userForm.roleCode}
                onChange={(e) => setUserForm({ ...userForm, roleCode: e.target.value as RoleCode })}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.code}>{r.code} — {r.name}</option>
                ))}
              </select>
            </div>
            {userForm.roleCode === 'LINE' && (
              <div>
                <label htmlFor="usr-line" className="mb-1 block text-xs font-semibold text-slate-700">
                  Penugasan Line (Scope BR-71)
                </label>
                <select
                  id="usr-line"
                  value={userForm.assignedLineId}
                  onChange={(e) => setUserForm({ ...userForm, assignedLineId: e.target.value })}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {linesOnly.map((l) => (
                    <option key={l.id} value={l.id}>{l.code} — {l.name}</option>
                  ))}
                </select>
              </div>
            )}
            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#1E40AF] text-sm font-semibold text-white hover:bg-blue-900"
            >
              <Plus className="h-4 w-4" />
              <span>Simpan User</span>
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Nama Lengkap</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Line Scope</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const line = u.assignedLineId
                    ? master?.locations.find((l) => l.id === u.assignedLineId)
                    : null;
                  return (
                    <tr key={u.id}>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold">{u.username}</td>
                      <td className="px-4 py-2.5 text-sm">
                        <div>{u.fullName}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status="SUBMITTED" label={u.roleCode} />
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                        {line ? line.code : 'Semua'}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={u.isActive ? 'RECEIVED' : 'VOID'} label={u.isActive ? 'AKTIF' : 'NONAKTIF'} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'roles' && can('admin:users') && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {roles.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-[#1E40AF]" />
                  <h2 className="font-display text-base font-bold text-slate-900">{r.name}</h2>
                </div>
                <StatusBadge status="SUBMITTED" label={r.code} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {r.permissions.map((perm) => (
                  <span
                    key={perm}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700"
                  >
                    {perm}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'audit' && can('admin:audit') && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Log Audit Trail (Append-Only)
              </h2>
              <p className="text-xs text-slate-500">
                Catatan mutasi data otomatis (tidak dapat diubah atau dihapus, BR-80 & BR-81).
              </p>
            </div>
            <input
              type="search"
              aria-label="Filter Audit Trail"
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              placeholder="Filter aksi, entitas, atau user..."
              className="h-9 w-64 rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Waktu (WIB)</th>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Aksi</th>
                  <th className="px-4 py-3">Entitas</th>
                  <th className="px-4 py-3">Detail Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAudits.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-400">#{a.id}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                      {formatJakartaDateTime(a.at)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold">{a.username}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status="SUBMITTED" label={a.action} />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                      {a.entity} ({a.entityId})
                    </td>
                    <td className="max-w-md truncate px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {JSON.stringify(a.after ?? a.before ?? {})}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
