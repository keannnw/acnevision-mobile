import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { UsageStats } from '@acnevision/shared';
import { api } from '../../../../shared/lib/runtime';
import { errMessage } from '../../../../shared/lib/errors';
import { ErrorBox, Spinner } from '../../../../app/components/ui';
import { useAdminRange } from './AdminLayout';
import { fillSeries, formatPeriod, takeFirst } from '../../lib/range';
import { AXIS_TICK, CHART_MARGIN, GRID_STROKE } from '../../lib/chart';

export function Kpi({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card p-4 md:p-4">
      <p className="text-xs text-ink-600">{label}</p>
      <p className="text-2xl font-bold text-ink-900">{typeof value === 'number' ? value.toLocaleString('id-ID') : value}</p>
    </div>
  );
}

export default function Dashboard() {
  const { range, limit, label } = useAdminRange();
  const [data, setData] = useState<UsageStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null); setError(null);
    api.adminUsage(range).then(setData).catch((e) => setError(errMessage(e)));
  }, [range]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Spinner label="Memuat..." />;
  const t = data.totals;
  const series = takeFirst(fillSeries(data.series, range, (period) => ({ period, guest_scans: 0, user_scans: 0, total_scans: 0, new_users: 0 })), limit);
  const tick = (p: string) => formatPeriod(p);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl">Dashboard Tren Pemakaian</h1>
        <p className="mt-1 text-sm">Periode {label} · menampilkan {series.length} data pertama</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Kpi label="Total Scan" value={t.scans} /><Kpi label="Scan Guest" value={t.guest_scans} /><Kpi label="Scan User" value={t.user_scans} />
        <Kpi label="User Terdaftar" value={t.registered_users} /><Kpi label="User Baru" value={t.new_users} /><Kpi label="User Aktif" value={t.active_users} />
      </div>
      <section className="card">
        <h3 className="mb-3">Jumlah scan per periode</h3>
        <div className="h-80">
          <ResponsiveContainer>
            <BarChart data={series} margin={CHART_MARGIN} barCategoryGap="20%">
              <CartesianGrid stroke={GRID_STROKE} vertical={false} />
              <XAxis dataKey="period" tickFormatter={tick} tick={AXIS_TICK} tickMargin={8} minTickGap={12} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tick={AXIS_TICK} width={40} />
              <Tooltip labelFormatter={(l) => tick(String(l))} cursor={{ fill: 'rgba(37,99,235,0.06)' }} />
              <Legend verticalAlign="top" height={32} iconType="circle" />
              <Bar dataKey="guest_scans" name="Tanpa akun" stackId="scan" fill="#94A3B8" />
              <Bar dataKey="user_scans" name="Pengguna" stackId="scan" fill="#2563EB" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section className="card">
        <h3 className="mb-3">User baru per periode</h3>
        <div className="h-72">
          <ResponsiveContainer>
            <BarChart data={series} margin={CHART_MARGIN} barCategoryGap="20%">
              <CartesianGrid stroke={GRID_STROKE} vertical={false} />
              <XAxis dataKey="period" tickFormatter={tick} tick={AXIS_TICK} tickMargin={8} minTickGap={12} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tick={AXIS_TICK} width={40} />
              <Tooltip labelFormatter={(l) => tick(String(l))} cursor={{ fill: 'rgba(37,99,235,0.06)' }} />
              <Bar dataKey="new_users" name="User baru" fill="#2563EB" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
