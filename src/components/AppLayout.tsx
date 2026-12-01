import React, { useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownToLine,
  Bell,
  Boxes,
  ClipboardList,
  Database,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/api/client';
import { formatJakartaDateTime } from '../lib/api/rules';
import { RoleCode } from '../types/mms';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: RoleCode[];
}

// DESIGN.md §5 Navigasi (per role)
const NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['ADMIN', 'PPIC', 'WAREHOUSE', 'LINE', 'MANAGEMENT'],
  },
  {
    to: '/master',
    label: 'Master Data',
    icon: Database,
    roles: ['ADMIN'],
  },
  {
    to: '/incoming',
    label: 'Incoming',
    icon: ArrowDownToLine,
    roles: ['ADMIN', 'WAREHOUSE'],
  },
  {
    to: '/stock',
    label: 'Stock',
    icon: Boxes,
    roles: ['ADMIN', 'PPIC', 'WAREHOUSE', 'MANAGEMENT'],
  },
  {
    to: '/pr',
    label: 'Production Request',
    icon: ClipboardList,
    roles: ['ADMIN', 'PPIC', 'WAREHOUSE'],
  },
  {
    to: '/kitting',
    label: 'Kitting & QR',
    icon: QrCode,
    roles: ['ADMIN', 'WAREHOUSE'],
  },
  {
    to: '/issue',
    label: 'Issue to Line',
    icon: Send,
    roles: ['ADMIN', 'WAREHOUSE'],
  },
  {
    to: '/line-ops',
    label: 'Terima / Usage / Return',
    icon: PackageCheck,
    roles: ['ADMIN', 'LINE'],
  },
  {
    to: '/traceability',
    label: 'Traceability',
    icon: GitBranch,
    roles: ['ADMIN', 'PPIC', 'WAREHOUSE', 'LINE', 'MANAGEMENT'],
  },
  {
    to: '/admin',
    label: 'Admin & Audit',
    icon: ShieldCheck,
    roles: ['ADMIN', 'MANAGEMENT'],
  },
];

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => apiClient.notifications.list(),
    enabled: Boolean(user),
  });

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const visibleNav = useMemo(() => {
    if (!user) return [];
    return NAV_ITEMS.filter((item) => item.roles.includes(user.roleCode));
  }, [user]);

  const currentTitle = useMemo(() => {
    const match = NAV_ITEMS.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    );
    return match?.label ?? 'MMS SMT';
  }, [location.pathname]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    navigate(`/traceability?q=${encodeURIComponent(q)}`);
  };

  const handleMarkRead = async (id: string) => {
    await apiClient.notifications.markRead(id);
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        aria-label="Navigasi Utama"
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1E40AF] font-mono text-xs font-bold text-white">
              SMT
            </div>
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              MMS SMT
            </span>
          </div>
          <button
            type="button"
            aria-label="Tutup menu samping"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#1E40AF] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="mb-3 space-y-0.5">
            <p className="truncate text-sm font-semibold text-slate-900">{user?.fullName}</p>
            <p className="text-xs text-slate-500">
              {user?.roleCode}
              {user?.assignedLineName ? ` · ${user.assignedLineName}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Buka menu navigasi"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-sm text-slate-500 sm:flex">
              <span>MMS SMT</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900">{currentTitle}</span>
            </div>
          </div>

          <div className="flex flex-1 items-center justify-end gap-3">
            <form onSubmit={handleQuickSearch} className="relative w-full max-w-xs sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Cari cepat QR atau Part Number"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Cari cepat QR / Part / Lot..."
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </form>

            <div className="relative">
              <button
                type="button"
                aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
                onClick={() => setNotifOpen((o) => !o)}
                className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1 font-mono text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Daftar Notifikasi"
                  className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-lg sm:w-96"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                    <h3 className="text-sm font-semibold text-slate-900">Notifikasi Sistem</h3>
                    <button
                      type="button"
                      aria-label="Tutup panel notifikasi"
                      onClick={() => setNotifOpen(false)}
                      className="rounded p-1 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-center text-xs text-slate-500">
                        Tidak ada notifikasi baru.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`flex items-start justify-between gap-2 p-3.5 ${
                            n.isRead ? 'bg-white' : 'bg-blue-50/40'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                            <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>
                            <p className="mt-1 font-mono text-[11px] text-slate-400">
                              {formatJakartaDateTime(n.createdAt)}
                            </p>
                          </div>
                          {!n.isRead && (
                            <button
                              type="button"
                              onClick={() => handleMarkRead(n.id)}
                              className="shrink-0 whitespace-nowrap rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-[#1E40AF] hover:bg-slate-50"
                            >
                              Tandai Baca
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
