import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SEVERITY_META, SEVERITY_ORDER, type ModelStats } from '@acnevision/shared';
import { api } from '../../../../shared/lib/runtime';
import { errMessage, pct } from '../../../../shared/lib/errors';
import { ErrorBox, Spinner } from '../../../../app/components/ui';
import { useAdminRange } from './AdminLayout';
import { formatPeriod, fillSeries, takeFirst } from '../../lib/range';
import { AXIS_TICK, CHART_MARGIN, GRID_STROKE } from '../../lib/chart';
import { Kpi } from './Dashboard';

const ms = (v?: number) => (v == null ? '-' : `${Math.round(v)} ms`);

export default function ModelMonitor() {
  const { range, limit, label } = useAdminRange();
  const [data, setData] = useState<ModelStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null); setError(null);
    api.adminModel(range).then(setData).catch((e) => setError(errMessage(e)));
  }, [range]);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Spinner label="Memuat..." />;
  const s = data.summary, m = data.active_models;
  // Fixed severity order; a level the API left out counts as zero.
  const dist = SEVERITY_ORDER.map((severity) => {
    const row = data.severity_distribution.find((d) => d.severity === severity);
    return { severity, label: SEVERITY_META[severity].label, fill: SEVERITY_META[severity].solid, scan_count: row?.scan_count ?? 0, avg_confidence: row?.avg_confidence ?? null, low_conf_rate: row?.low_conf_rate ?? null };
  });
  const series = takeFirst(fillSeries(data.series, range, (period) => ({ period, avg_detection_ms: null, avg_classification_ms: null, avg_total_ms: null, error_rate: null, low_confidence_rate: null, avg_confidence: null } as unknown as ModelStats['series'][number])), limit);
  const tick = (p: string) => formatPeriod(p);
  const noData = s.requests === 0;
  const f1 = m.classification.metrics?.macro_f1, acc = m.classification.metrics?.accuracy;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl">Monitoring Model</h1>
        <p className="mt-1 text-sm">Periode {label} · menampilkan {series.length} data pertama</p>
      </div>
      {noData && (
        <div role="status" className="rounded-card border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Belum ada inferensi tercatat pada periode ini. Metrik dihitung dari scan yang diproses backend sejak terakhir dinyalakan,
          jadi angka masih 0 sampai ada scan, dan kembali kosong setelah backend di-restart.
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="card"><p className="text-xs">Model deteksi</p><p className="font-semibold text-ink-900">{m.detection.name}</p><p className="text-sm">versi {m.detection.version}</p></div>
        <div className="card"><p className="text-xs">Model klasifikasi</p><p className="font-semibold text-ink-900">{m.classification.name}</p>
          <p className="text-sm">versi {m.classification.version}</p>
          {(f1 != null || acc != null) && (
            <p className="text-sm">
              {f1 != null && `macro-F1 ${pct(f1, 1)}`}{f1 != null && acc != null && ' · '}{acc != null && `akurasi 4 kelas ${pct(acc, 1)}`}
            </p>
          )}</div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Rata-rata latency" value={`${Math.round(s.avg_total_ms)} ms`} /><Kpi label="p95 latency" value={`${Math.round(s.p95_total_ms)} ms`} />
        <Kpi label="Error rate" value={pct(s.error_rate, 1)} /><Kpi label="No-lesion rate" value={pct(s.no_lesion_rate, 1)} /><Kpi label="Low-confidence rate" value={pct(s.low_confidence_rate, 1)} />
      </div>

      <section className="card space-y-4">
        <h3>Cara membaca latency</h3>
        <dl className="grid gap-3 text-sm md:grid-cols-2">
          <div><dt className="font-semibold text-ink-900">Rata-rata latency</dt><dd>Waktu proses tipikal satu scan (jumlah seluruh waktu dibagi jumlah scan). Satu scan yang sangat lambat ikut menaikkan angka ini sedikit.</dd></div>
          <div><dt className="font-semibold text-ink-900">p95 latency</dt><dd>95% scan selesai lebih cepat dari angka ini, jadi hanya 5% yang lebih lambat. Menunjukkan kasus lambat yang dirasakan pengguna. Selisih besar dengan rata-rata berarti ada scan yang jauh lebih lambat dari biasanya.</dd></div>
        </dl>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="text-xs text-ink-600"><th className="py-2 pr-3 font-semibold">Tahap</th><th className="py-2 pr-3 font-semibold">Rata-rata</th><th className="py-2 pr-3 font-semibold">p95</th><th className="py-2 font-semibold">Dijalankan</th></tr></thead>
            <tbody>
              <tr><td className="py-2 pr-3">Deteksi (mencari jerawat)</td><td className="pr-3">{ms(s.avg_detection_ms)}</td><td className="pr-3">{ms(s.p95_detection_ms)}</td><td>{s.detection_inferences ?? '-'} scan</td></tr>
              <tr><td className="py-2 pr-3">Klasifikasi (tingkat keparahan)</td><td className="pr-3">{ms(s.avg_classification_ms)}</td><td className="pr-3">{ms(s.p95_classification_ms)}</td><td>{s.classification_inferences ?? '-'} scan</td></tr>
              <tr className="font-semibold text-ink-900"><td className="py-2 pr-3">Total</td><td className="pr-3">{ms(s.avg_total_ms)}</td><td className="pr-3">{ms(s.p95_total_ms)}</td><td>{s.requests} scan</td></tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-ink-600">Klasifikasi hanya berjalan jika deteksi menemukan jerawat, jadi jumlahnya bisa lebih sedikit dari deteksi.</p>
      </section>

      <section className="card"><h3 className="mb-3">Latency per periode (ms)</h3>
        <div className="h-72"><ResponsiveContainer><LineChart data={series} margin={CHART_MARGIN}>
          <CartesianGrid stroke={GRID_STROKE} vertical={false} /><XAxis dataKey="period" tickFormatter={tick} tick={AXIS_TICK} tickMargin={8} minTickGap={12} interval="preserveStartEnd" /><YAxis tick={AXIS_TICK} width={44} /><Tooltip labelFormatter={(l) => tick(String(l))} /><Legend verticalAlign="top" height={32} iconType="circle" />
          <Line dataKey="avg_detection_ms" name="Deteksi" stroke="#F97316" dot={false} strokeWidth={2} />
          <Line dataKey="avg_classification_ms" name="Klasifikasi" stroke="#0EA5E9" dot={false} strokeWidth={2} />
          <Line dataKey="avg_total_ms" name="Total" stroke="#2563EB" dot={false} strokeWidth={2} />
        </LineChart></ResponsiveContainer></div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card"><h3 className="mb-3">Distribusi prediksi per tingkat keparahan</h3>
          <div className="h-60"><ResponsiveContainer><BarChart data={dist}>
            <CartesianGrid stroke={GRID_STROKE} vertical={false} /><XAxis dataKey="label" tick={AXIS_TICK} tickMargin={8} /><YAxis allowDecimals={false} tick={AXIS_TICK} width={40} /><Tooltip />
            <Bar dataKey="scan_count" name="Jumlah scan" radius={[4, 4, 0, 0]} fill="#2563EB">
              {dist.map((d) => <Cell key={d.severity} fill={d.fill} />)}
            </Bar>
          </BarChart></ResponsiveContainer></div>
          <table className="mt-4 w-full text-left text-sm">
            <thead className="text-xs uppercase text-ink-600"><tr><th className="py-2">Tingkat</th><th>Avg confidence</th><th>Low-conf</th></tr></thead>
            <tbody className="divide-y divide-border">{dist.map((d) => (
              <tr key={d.severity}><td className="py-2"><span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: d.fill }} aria-hidden />{d.label}</td><td>{pct(d.avg_confidence, 1)}</td><td>{pct(d.low_conf_rate, 1)}</td></tr>
            ))}</tbody>
          </table>
        </section>

        <section className="card"><h3 className="mb-3">Tingkat keyakinan rendah &amp; rata-rata keyakinan (indikator drift)</h3>
          <div className="h-72"><ResponsiveContainer><LineChart data={series} margin={CHART_MARGIN}>
            <CartesianGrid stroke={GRID_STROKE} vertical={false} /><XAxis dataKey="period" tickFormatter={tick} tick={AXIS_TICK} tickMargin={8} minTickGap={12} interval="preserveStartEnd" />
            <YAxis domain={[0, 1]} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} tick={AXIS_TICK} width={44} />
            <Tooltip labelFormatter={(l) => tick(String(l))} formatter={(v: number) => pct(v, 1)} /><Legend verticalAlign="top" height={32} iconType="circle" />
            <ReferenceLine y={0.2} stroke="#DC2626" strokeDasharray="5 4" label={{ value: 'Ambang 20%', fontSize: 11, fill: '#DC2626', position: 'insideTopRight' }} />
            <Line dataKey="low_confidence_rate" name="Tingkat keyakinan rendah" stroke="#F59E0B" dot={false} strokeWidth={2} />
            <Line dataKey="avg_confidence" name="Rata-rata keyakinan" stroke="#16A34A" dot={false} strokeWidth={2} />
          </LineChart></ResponsiveContainer></div>
        </section>
      </div>
    </div>
  );
}
