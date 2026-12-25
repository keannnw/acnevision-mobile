import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { ModelServerStats, ModelUrlInfo, ScanTotals } from '@acnevision/shared';
import { api } from '../../../../shared/lib/runtime';
import { errMessage, pct } from '../../../../shared/lib/errors';
import { useUi } from '../../../../shared/store/ui';
import { ErrorBox, Spinner } from '../../../../app/components/ui';
import { Kpi } from './Dashboard';

const METRICS: { key: string; label: string; percent: boolean }[] = [
  { key: 'f1', label: 'F1', percent: true },
  { key: 'recall', label: 'Recall', percent: true },
  { key: 'precision', label: 'Precision', percent: true },
  { key: 'ap50', label: 'AP50', percent: true },
  { key: 'mae', label: 'MAE (jumlah lesi)', percent: false },
];

export default function ModelServer() {
  const toast = useUi((s) => s.toast);
  const [url, setUrl] = useState<ModelUrlInfo | null>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [totals, setTotals] = useState<ScanTotals | null>(null);
  const [server, setServer] = useState<ModelServerStats | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The model server can be offline (502/504) while URL and totals still load, so its error stays separate.
  const loadServer = useCallback(() => {
    setServer(null); setServerError(null);
    api.adminModelServer().then(setServer).catch((e) => setServerError(errMessage(e)));
  }, []);

  useEffect(() => {
    api.adminGetModelUrl().then((u) => { setUrl(u); setDraft(u.model_url); }).catch((e) => setError(errMessage(e)));
    api.adminScanTotals().then(setTotals).catch(() => setTotals(null));
    loadServer();
  }, [loadServer]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const next = await api.adminSetModelUrl(draft.trim());
      setUrl(next); setDraft(next.model_url);
      toast('URL server model diperbarui');
      loadServer();
    } catch (err) { toast(errMessage(err), 'error'); }
    finally { setSaving(false); }
  }

  if (error) return <ErrorBox message={error} />;
  if (!url) return <Spinner label="Memuat..." />;
  const det = server?.active_models.detection;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Server Model</h1>

      {totals && (
        <div className="grid grid-cols-2 gap-3 lg:max-w-md">
          <Kpi label="Total scan tersimpan" value={totals.total_scans} />
          <Kpi label="Pengguna unik" value={totals.unique_users} />
        </div>
      )}

      <section className="card space-y-3">
        <h3>URL server model</h3>
        <p className="text-sm">
          Sumber: <span className="font-semibold text-ink-900">{url.source === 'runtime' ? 'diubah lewat admin (sementara)' : 'konfigurasi server (.env)'}</span>.
          Perubahan lewat sini hilang saat backend restart.
        </p>
        <form onSubmit={save} className="flex flex-col gap-2 sm:flex-row">
          <input className="input flex-1" type="url" required inputMode="url" aria-label="URL server model" placeholder="https://..." value={draft} onChange={(e) => setDraft(e.target.value)} />
          <button className="btn-primary" disabled={saving || draft.trim() === url.model_url}>{saving ? 'Menyimpan...' : 'Simpan URL'}</button>
        </form>
        <p className="text-xs">Harus berupa URL HTTPS publik tanpa kredensial, query, atau fragment.</p>
      </section>

      <section className="card space-y-3">
        <h3>Model deteksi aktif</h3>
        {serverError && <ErrorBox message={serverError} onRetry={loadServer} />}
        {!server && !serverError && <Spinner label="Menghubungi server model..." />}
        {det && (
          <>
            <p className="font-semibold text-ink-900">{det.name}</p>
            <p className="break-all font-mono text-xs">SHA-256: {det.weights_sha256}</p>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {METRICS.filter((m) => det.metrics[m.key] != null).map((m) => (
                <Kpi key={m.key} label={m.label} value={m.percent ? pct(det.metrics[m.key], 1) : String(det.metrics[m.key])} />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
