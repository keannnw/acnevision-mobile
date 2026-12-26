import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useOutletContext } from 'react-router-dom';
import { Activity, BarChart3, ClipboardList, LogOut, Users } from 'lucide-react';
import type { DateRange } from '@acnevision/shared';
import { buildRange, lastSelectableMonth, LIMIT_OPTIONS, MONTH_NAMES, rangeLabel, yearOptions, type Limit } from '../../lib/range';
import { useAuth } from '../../../auth/store/auth';
import { Logo, Modal, Toasts } from '../../../../app/components/ui';

/** range: what the API is asked for. limit: how many of the latest points the charts show. label: e.g. "Desember 2026". */
export interface AdminCtx { range: DateRange; limit: Limit; label: string }
export const useAdminRange = () => useOutletContext<AdminCtx>();

const nav = [
  { to: '/admin', end: true, icon: BarChart3, label: 'Dashboard' },
  { to: '/admin/model', icon: Activity, label: 'Monitoring Model' },
  { to: '/admin/users', icon: Users, label: 'Kelola User' },
  { to: '/admin/audit', icon: ClipboardList, label: 'Audit Log' },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const today = useMemo(() => new Date(), []);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState<number | null>(today.getMonth() + 1);
  const [limit, setLimit] = useState<Limit>(50);
  const range = useMemo<DateRange>(() => buildRange(year, month, today), [year, month, today]);
  const label = rangeLabel(year, month);
  const maxMonth = lastSelectableMonth(year, today);

  function changeYear(next: number) {
    setYear(next);
    // Switching to the current year must not leave a month that has not started yet selected.
    if (month !== null && month > lastSelectableMonth(next, today)) setMonth(lastSelectableMonth(next, today));
  }

  // Navigate even if the sign-out request fails (e.g. offline), so the admin never stays stuck on this page.
  async function doLogout() {
    setLoggingOut(true);
    try { await logout(); } catch { /* local session is cleared below by the redirect */ }
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="border-b border-border bg-surface md:w-60 md:border-b-0 md:border-r">
        <div className="flex h-16 items-center px-4"><Link to="/"><Logo /></Link></div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:pb-0" aria-label="Navigasi admin">
          {nav.map(({ to, icon: Icon, label, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => `flex items-center gap-2 whitespace-nowrap rounded-btn px-3 py-2.5 text-sm font-medium ${isActive ? 'bg-primary-50 text-primary-600' : 'text-ink-600 hover:bg-slate-50'}`}>
              <Icon className="h-4 w-4" aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex-1">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3">
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="mb-0.5 block text-[11px] font-medium text-ink-600" htmlFor="adm-month">Bulan</label>
              <select id="adm-month" className="input w-auto" value={month ?? 'all'} onChange={(e) => setMonth(e.target.value === 'all' ? null : Number(e.target.value))}>
                <option value="all">Semua bulan</option>
                {MONTH_NAMES.slice(0, maxMonth).map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-0.5 block text-[11px] font-medium text-ink-600" htmlFor="adm-year">Tahun</label>
              <select id="adm-year" className="input w-auto" value={year} onChange={(e) => changeYear(Number(e.target.value))}>
                {yearOptions(today).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-0.5 block text-[11px] font-medium text-ink-600" htmlFor="adm-limit">Jumlah data</label>
              <select id="adm-limit" className="input w-auto" value={limit} onChange={(e) => setLimit(Number(e.target.value) as Limit)}>
                {LIMIT_OPTIONS.map((n) => <option key={n} value={n}>{n} data</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
            <span className="truncate max-w-[140px] sm:max-w-none">{user?.full_name ?? user?.email}</span>
            <button className="btn-outline inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-red-600" onClick={() => setConfirmLogout(true)}>
              <LogOut className="h-3.5 w-3.5" aria-hidden /> Keluar
            </button>
          </div>
        </header>
        <main className="p-3 sm:p-4 md:p-6 overflow-x-hidden"><Outlet context={{ range, limit, label } satisfies AdminCtx} /></main>
      </div>
      {confirmLogout && (
        <Modal title="Keluar dari admin?" onClose={() => !loggingOut && setConfirmLogout(false)}>
          <p className="mb-5 text-sm">Kamu akan keluar dari akun <span className="font-semibold text-ink-900">{user?.email}</span>.</p>
          <div className="flex gap-3">
            <button className="btn-outline flex-1" disabled={loggingOut} onClick={() => setConfirmLogout(false)}>Batal</button>
            <button className="btn-primary flex-1" disabled={loggingOut} onClick={doLogout}>{loggingOut ? 'Keluar...' : 'Ya, keluar'}</button>
          </div>
        </Modal>
      )}
      <Toasts />
    </div>
  );
}
