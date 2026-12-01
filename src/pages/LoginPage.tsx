import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, LogIn, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AppError } from '../lib/api/errors';
import { useToast } from '../components/ToastProvider';

const DEMO_ACCOUNTS = [
  { username: 'admin', role: 'ADMIN', label: 'Administrator', desc: 'Master Data, User/Role, Audit & Semua Modul' },
  { username: 'ppic', role: 'PPIC', label: 'PPIC / Planner', desc: 'Buat & Submit PR, Pantau Stok & Traceability' },
  { username: 'warehouse', role: 'WAREHOUSE', label: 'Warehouse Operator', desc: 'Incoming, Kitting + QR Code, Issue to Line' },
  { username: 'line1', role: 'LINE', label: 'Line Operator (SMT-01)', desc: 'Terima QR di Line SMT-01, Usage Mesin & Return' },
  { username: 'line2', role: 'LINE', label: 'Line Operator (SMT-02)', desc: 'Terima QR di Line SMT-02, Usage Mesin & Return' },
  { username: 'management', role: 'MANAGEMENT', label: 'Management Viewer', desc: 'Dashboard KPI, Traceability & Audit Trail' },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('demo123');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const performLogin = async (targetUser: string, targetPass: string) => {
    setError(null);
    setLoading(true);
    try {
      const logged = await login(targetUser, targetPass);
      showToast({
        variant: 'success',
        title: `Selamat datang, ${logged.fullName}`,
        message: `Masuk sebagai ${logged.roleName}`,
      });
      navigate('/');
    } catch (err) {
      const e = err as AppError;
      setError(e.message || 'Gagal login.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLogin(username, password);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4 sm:p-6">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12">
        {/* Left Form */}
        <div className="flex flex-col justify-center p-6 sm:p-10 lg:col-span-5">
          <div className="mb-8">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#1E40AF] font-mono text-sm font-bold text-white">
              SMT
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Material Management System
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Masuk untuk mengelola Incoming, Kitting berbasis QR Code, Issue to Line, dan Traceability SMT.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-username" className="mb-1.5 block text-sm font-medium text-slate-700">
                Username
              </label>
              <input
                id="login-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-blue-100"
                placeholder="admin / ppic / warehouse / line1"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#DC2626]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-900 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              <span>{loading ? 'Memproses...' : 'Masuk ke Sistem'}</span>
            </button>
          </form>
        </div>

        {/* Right Quick Role Selector */}
        <div className="border-t border-slate-200 bg-slate-50 p-6 sm:p-10 lg:col-span-7 lg:border-l lg:border-t-0">
          <h2 className="font-display text-base font-bold text-slate-900">
            Akses Cepat Berdasarkan Role (Demo)
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Pilih salah satu akun di bawah ini untuk langsung menguji hak akses menu dan aturan bisnis tiap departemen.
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                onClick={() => performLogin(acc.username, 'demo123')}
                className="flex flex-col items-start rounded-lg border border-slate-200 bg-white p-4 text-left transition-colors hover:border-[#1E40AF] hover:bg-blue-50/30"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900">{acc.label}</span>
                  <UserCheck className="h-4 w-4 text-[#1E40AF]" />
                </div>
                <p className="mt-1 text-xs text-slate-600">{acc.desc}</p>
                <span className="mt-2.5 font-mono text-[11px] font-semibold text-[#1E40AF]">
                  @{acc.username} · {acc.role}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
