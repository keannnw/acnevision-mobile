import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Info } from 'lucide-react';
import { useAuth } from '../../auth/store/auth';
import { useScan } from '../../scan/store/scan';
import { ApiRequestError } from '@acnevision/shared';
import { api } from '../../../shared/lib/runtime';
import { errMessage } from '../../../shared/lib/errors';
import { clearLocalScanPhotos } from '../../history/lib/localScanPhotos';
import { ErrorBox, Modal } from '../../../app/components/ui';

export default function DeleteData() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const resetScanStore = useScan((s) => s.reset);

  const [scanCount, setScanCount] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [confirmAccountModal, setConfirmAccountModal] = useState(false);
  const [deletedMode, setDeletedMode] = useState<'data' | 'account' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api
      .listScans(1, 50)
      .then((res) => setScanCount(res.total))
      .catch(() => {});
  }, [user]);

  // Older backends may not have the bulk endpoints yet (404/405/501): fall back to deleting item by item.
  const isMissingMethod = (e: unknown) =>
    e instanceof ApiRequestError && (e.status === 404 || e.status === 405 || e.status === 501);

  /** Re-reads page 1 and deletes everything on it until nothing is left; fails if a whole round makes no progress. */
  async function drain<T>(list: () => Promise<T[]>, remove: (item: T) => Promise<unknown>, label: string) {
    for (let round = 0; round < 40; round++) {
      const items = await list();
      if (items.length === 0) return;
      const results = await Promise.allSettled(items.map(remove));
      if (results.every((r) => r.status === 'rejected')) throw new Error(`${label} gagal dihapus. Coba lagi.`);
    }
  }

  // Fails loudly: the old version swallowed every error and only looked at the first 50 items,
  // so an entry that could not be deleted stayed in Riwayat while the screen said "deleted".
  const purgeUserData = async () => {
    if (!user) return;

    try {
      await api.deleteAllScans();
    } catch (e) {
      if (!isMissingMethod(e)) throw e;
      await drain(async () => (await api.listScans(1, 50)).items, (s) => api.deleteScan(s.scan_id), 'Riwayat');
    }

    try {
      await api.deleteAllConversations();
    } catch (e) {
      if (!isMissingMethod(e)) throw e;
      await drain(async () => (await api.listConversations(1)).items, (c) => api.deleteConversation(c.conversation_id), 'Percakapan');
    }

    const left = await api.listScans(1, 1);
    if (left.total > 0) throw new Error(`${left.total} riwayat belum terhapus. Coba lagi.`);
    clearLocalScanPhotos(user.id);
  };

  const handleDeleteAll = async () => {
    setDeleting(true);
    setError(null);
    try {
      await purgeUserData();
      resetScanStore();
      setDeletedMode('data');
    } catch (err) {
      setError(errMessage(err, 'Gagal menghapus semua data.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    setDeletingAccount(true);
    setError(null);
    try {
      await api.deleteAccount();
      clearLocalScanPhotos(user.id);
      resetScanStore();
      await logout().catch(() => {});
      setConfirmAccountModal(false);
      setDeletedMode('account');
    } catch (err) {
      setConfirmAccountModal(false);
      if (err instanceof ApiRequestError && (err.status === 404 || err.status === 405 || err.status === 501)) {
        setError(
          'Endpoint penghapusan akun permanen (DELETE /api/v1/me) belum diaktifkan di server backend. Seluruh data pindai dan percakapan tetap dapat dihapus lewat tombol "Ya, hapus semua data".',
        );
      } else {
        setError(errMessage(err, 'Gagal menghapus akun secara permanen.'));
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  // Completion view: calm confirmation instead of an alarming red block.
  if (deletedMode) {
    const isAccount = deletedMode === 'account';
    return (
      <div className="flex-1 flex flex-col justify-between bg-white p-5">
        <div className="flex-1 flex flex-col items-center justify-center text-center space-y-5" role="status">
          <div className="relative">
            <span className="absolute inset-0 rounded-full bg-emerald-100 animate-ping opacity-60" aria-hidden />
            <div className="relative w-20 h-20 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
              <div className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30">
                <Check className="w-7 h-7 stroke-[3]" aria-hidden />
              </div>
            </div>
          </div>
          <div className="space-y-2 max-w-[18rem]">
            <h1 className="text-[22px] font-extrabold text-slate-900 leading-snug tracking-tight">
              {isAccount ? 'Akun & data berhasil dihapus' : 'Semua data berhasil dihapus'}
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              {isAccount
                ? 'Akun, riwayat pemindaian, foto, dan percakapanmu sudah dihapus permanen.'
                : 'Riwayat pemindaian, foto, dan percakapanmu sudah dihapus. Akunmu tetap bisa dipakai.'}
            </p>
          </div>
        </div>

        <button
          onClick={() => navigate(deletedMode === 'data' && user ? '/dashboard' : '/', { replace: true })}
          className="w-full bg-[#2563EB] hover:bg-blue-700 active:scale-[0.99] text-white font-semibold text-sm py-3.5 rounded-2xl shadow-lg shadow-blue-500/20 transition-all"
        >
          Kembali ke beranda
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col justify-between bg-white overflow-y-auto">
      <div className="px-5 pt-4 pb-6 space-y-5">
        {/* Top Bar */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/profile')}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Kembali"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>
          <h1 className="text-[17px] font-bold text-slate-900">Hapus data &amp; akun</h1>
        </div>

        {error && <ErrorBox message={error} />}

        {/* Red Warning Card */}
        <div className="bg-[#FEE2E2]/65 rounded-[24px] p-5 space-y-2.5 border border-red-200/60">
          <div className="w-9 h-9 rounded-full border border-amber-700/40 text-amber-800 flex items-center justify-center">
            <Info className="w-4 h-4" />
          </div>
          <h2 className="text-[22px] font-extrabold text-slate-900 leading-snug tracking-tight">
            Hapus semua data kulitmu?
          </h2>
          <p className="text-xs font-semibold text-red-700 leading-relaxed">
            Tindakan ini permanen dan tidak bisa dibatalkan.
          </p>
        </div>

        {/* Items list */}
        <div className="bg-[#F8FAFC] rounded-[20px] p-4 space-y-2 border border-slate-100">
          <h3 className="text-xs font-bold text-slate-900">Yang akan dihapus</h3>
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc list-inside">
            <li>Semua foto yang kamu setujui untuk disimpan</li>
            <li>{scanCount} hasil analisis dan riwayat pemindaian</li>
            <li>Riwayat percakapan konsultasi serta data perbandingan</li>
          </ul>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed px-0.5">
          Tombol merah hanya menghapus riwayat data sehingga akun tetap bisa dipakai. Jika ingin menutup profil sepenuhnya, pilih opsi hapus akun permanen di bawah.
        </p>
      </div>

      {/* Bottom Action Buttons */}
      <div className="px-5 pb-6 space-y-2.5">
        <button
          onClick={() => navigate('/profile')}
          disabled={deleting || deletingAccount}
          className="w-full bg-[#EEF4FF] hover:bg-blue-100/80 text-[#2563EB] font-semibold text-sm py-3.5 rounded-2xl transition-colors disabled:opacity-60"
        >
          Batal, pertahankan data
        </button>

        <button
          onClick={handleDeleteAll}
          disabled={deleting || deletingAccount}
          className="w-full bg-[#C04646] hover:bg-red-700 active:scale-[0.99] text-white font-semibold text-sm py-3.5 rounded-2xl shadow-lg shadow-red-500/20 transition-all disabled:opacity-60"
        >
          {deleting ? 'Menghapus data...' : 'Ya, hapus semua data'}
        </button>

        {user && (
          <button
            type="button"
            onClick={() => setConfirmAccountModal(true)}
            disabled={deleting || deletingAccount}
            className="w-full border border-red-200 text-red-700 hover:bg-red-50 font-semibold text-xs py-3 rounded-2xl transition-colors disabled:opacity-60"
          >
            Hapus akun secara permanen
          </button>
        )}
      </div>

      {confirmAccountModal && (
        <Modal title="Hapus akun permanen?" onClose={() => !deletingAccount && setConfirmAccountModal(false)}>
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Seluruh riwayat pemindaian, foto lokal, percakapan AI, serta akun <span className="font-semibold text-slate-900">{user?.email}</span> akan dihapus permanen dan kamu akan langsung keluar dari aplikasi.
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setConfirmAccountModal(false)}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs py-3 rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={handleDeleteAccount}
                className="flex-1 bg-[#C04646] hover:bg-red-700 text-white font-semibold text-xs py-3 rounded-xl transition-colors disabled:opacity-60"
              >
                {deletingAccount ? 'Menghapus...' : 'Ya, hapus akun'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
