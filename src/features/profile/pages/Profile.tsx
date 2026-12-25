import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, LogOut } from 'lucide-react';
import { api } from '../../../shared/lib/runtime';
import { errMessage } from '../../../shared/lib/errors';
import { useAuth } from '../../auth/store/auth';
import { useUi } from '../../../shared/store/ui';
import { validateNewPassword } from '../../auth/lib/authForm';
import { PasswordChecklist } from '../../auth/components/PasswordChecklist';
import { useSettings } from '../store/settings';
import { Modal } from '../../../app/components/ui';
import { IosInstallHint } from '../../../app/components/mobile/IosInstallHint';

export default function Profile() {
  const { user, setUser, logout, changePassword } = useAuth();
  const toast = useUi((s) => s.toast);
  const navigate = useNavigate();

  const { setCameraIntroSeen } = useSettings();

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);

  const [nameInput, setNameInput] = useState(user?.full_name ?? '');
  const [busy, setBusy] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const displayName = user?.full_name?.trim() || user?.email?.split('@')[0] || 'Tamu';
  const initial = displayName[0]?.toUpperCase() || 'U';

  const handleSaveAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return toast('Username tidak boleh kosong.', 'error');
    setBusy(true);
    try {
      setUser(await api.updateMe({ full_name: nameInput.trim() }));
      toast('Username diperbarui');
    } catch (err) {
      toast(errMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!currentPw) return toast('Masukkan kata sandi saat ini.', 'error');
    const rule = validateNewPassword(newPw);
    if (rule) return toast(rule, 'error');
    if (newPw === currentPw) return toast('Kata sandi baru harus berbeda dari yang lama.', 'error');
    if (newPw !== confirmPw) return toast('Konfirmasi kata sandi tidak sama.', 'error');
    setPwBusy(true);
    try {
      await changePassword(user.email, currentPw, newPw);
      toast('Kata sandi diperbarui');
      setCurrentPw(''); setNewPw(''); setConfirmPw('');
    } catch (err) {
      toast(errMessage(err), 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleManageCamera = () => {
    setCameraIntroSeen(false);
    navigate('/scan');
  };

  return (
    <div className="flex-1 flex flex-col justify-between bg-white overflow-y-auto">
      <div className="px-5 pt-4 pb-6 space-y-4">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(user ? '/dashboard' : '/')}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Kembali"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>
          <h1 className="text-[17px] font-bold text-slate-900">Profil &amp; pengaturan</h1>
        </div>

        {/* Account Summary Card */}
        <div className="bg-[#EEF4FF]/70 rounded-[24px] p-4 space-y-3 border border-blue-100/60">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-white text-[#2563EB] font-bold text-lg flex items-center justify-center shadow-xs">
              {initial}
            </div>
            <div className="min-w-0">
              <p className="text-base font-extrabold text-slate-900 truncate">{displayName}</p>
              <p className="text-xs text-slate-500">
                {user ? (user.role === 'admin' ? 'Akun Admin' : 'Akun pribadi') : 'Mode Tamu'}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              if (!user) navigate('/login?redirectTo=%2Fprofile');
              else {
                setNameInput(user.full_name ?? '');
                setAccountModalOpen(true);
              }
            }}
            className="w-full flex items-center justify-between pt-2 border-t border-blue-200/50 text-xs font-semibold text-[#2563EB]"
          >
            <span>{user ? 'Kelola akun' : 'Masuk ke akun'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Info & Panduan Card */}
        <div className="bg-[#F8FAFC] rounded-[24px] p-4 space-y-2.5 border border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Informasi aplikasi</h2>
          <Link
            to="/how-it-works"
            className="w-full flex items-center justify-between text-xs py-1 text-[#2563EB] font-medium"
          >
            <span>Cara kerja AcneVision AI</span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </Link>
          <Link
            to="/about"
            className="w-full flex items-center justify-between text-xs py-1 text-[#2563EB] font-medium"
          >
            <span>Tentang aplikasi</span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </Link>
        </div>

        {/* Privacy & Data Card */}
        <div className="bg-[#F8FAFC] rounded-[24px] p-4 space-y-3 border border-slate-100">
          <h2 className="text-sm font-bold text-slate-900">Privasi &amp; data</h2>

          <button
            type="button"
            onClick={() => setPrivacyModalOpen(true)}
            className="w-full flex items-center justify-between text-xs py-1 text-[#2563EB] font-medium"
          >
            <span>Kebijakan privasi</span>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={handleManageCamera}
            className="w-full flex items-center justify-between text-xs py-1 text-[#2563EB] font-medium"
          >
            <span>Izin kamera</span>
            <span className="font-semibold">Kelola</span>
          </button>

          <Link
            to="/profile/delete-data"
            className="w-full flex items-center justify-between text-xs py-1 text-red-600 font-semibold"
          >
            <span>Hapus data &amp; akun</span>
            <ChevronRight className="w-4 h-4 text-red-400" />
          </Link>

          <p className="text-[11px] text-slate-400 pt-1 leading-relaxed">
            Foto tidak disimpan tanpa persetujuanmu. Kamu bisa menghapusnya kapan saja.
          </p>
        </div>

        <IosInstallHint />
      </div>

      {/* Footer */}
      <div className="px-5 pb-6 space-y-3">
        <div className="text-center text-[11px] text-slate-400 space-y-0.5">
          <p>AcneVision AI · Versi 1.0</p>
          <p>Teman memahami kulit, bukan pengganti dokter.</p>
        </div>

        <button
          onClick={() => navigate(user ? '/dashboard' : '/')}
          className="w-full bg-[#EEF4FF] hover:bg-blue-100/80 text-[#2563EB] font-semibold text-sm py-3.5 rounded-2xl transition-colors"
        >
          Kembali ke beranda
        </button>

        {user && (
          <button
            type="button"
            onClick={handleLogout}
            className="w-full border border-red-200 text-red-600 hover:bg-red-50 font-semibold text-sm py-3 rounded-2xl flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" aria-hidden />
            <span>Keluar dari akun</span>
          </button>
        )}
      </div>

      {/* Modal: Kelola Akun (username + ganti kata sandi) */}
      {accountModalOpen && user && (
        <Modal title="Kelola Akun" onClose={() => setAccountModalOpen(false)}>
          <div className="space-y-5">
            <form onSubmit={handleSaveAccount} className="space-y-3">
              <div>
                <label htmlFor="profile-name" className="mb-1 block text-xs font-semibold text-slate-700">
                  Username
                </label>
                <input
                  id="profile-name"
                  className="input"
                  value={nameInput}
                  maxLength={60}
                  autoComplete="username"
                  onChange={(e) => setNameInput(e.target.value)}
                />
              </div>
              <button
                type="submit"
                disabled={busy || nameInput.trim() === (user.full_name ?? '').trim()}
                className="w-full bg-[#2563EB] text-white font-semibold text-sm py-2.5 rounded-xl disabled:opacity-60"
              >
                {busy ? 'Menyimpan...' : 'Simpan username'}
              </button>
            </form>

            <form onSubmit={handleChangePassword} className="space-y-3 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-bold text-slate-900">Ganti kata sandi</h3>
              <div>
                <label htmlFor="current-password" className="mb-1 block text-xs font-semibold text-slate-700">
                  Kata sandi saat ini
                </label>
                <input id="current-password" type="password" autoComplete="current-password" className="input" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} />
              </div>
              <div>
                <label htmlFor="new-password" className="mb-1 block text-xs font-semibold text-slate-700">
                  Kata sandi baru
                </label>
                <input id="new-password" type="password" autoComplete="new-password" className="input" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
                <PasswordChecklist password={newPw} />
              </div>
              <div>
                <label htmlFor="confirm-password" className="mb-1 block text-xs font-semibold text-slate-700">
                  Ulangi kata sandi baru
                </label>
                <input id="confirm-password" type="password" autoComplete="new-password" className="input" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} />
              </div>
              <button
                type="submit"
                disabled={pwBusy}
                className="w-full bg-[#2563EB] text-white font-semibold text-sm py-2.5 rounded-xl disabled:opacity-60"
              >
                {pwBusy ? 'Menyimpan...' : 'Ganti kata sandi'}
              </button>
            </form>
          </div>
        </Modal>
      )}

      {/* Modal: Kebijakan Privasi */}
      {privacyModalOpen && (
        <Modal title="Kebijakan Privasi" onClose={() => setPrivacyModalOpen(false)}>
          <div className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
            <p>
              AcneVision AI memproses foto wajah secara aman. Foto tidak pernah disimpan otomatis tanpa persetujuan per foto yang kamu berikan.
            </p>
            <p>
              Kamu dapat menghapus seluruh data foto, riwayat analisis, dan percakapan kapan saja melalui halaman Hapus Data.
            </p>
            <button
              onClick={() => setPrivacyModalOpen(false)}
              className="w-full mt-2 bg-[#2563EB] text-white font-semibold py-2.5 rounded-xl"
            >
              Tutup
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
