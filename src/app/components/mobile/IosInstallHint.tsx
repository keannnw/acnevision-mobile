import { useState } from 'react';
import { PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { dismissIosInstallHint, shouldShowIosInstallHint } from '../../../shared/lib/platform';

/** Subtle Add-to-Home-Screen guide shown only on mobile iOS browsers (not inside standalone PWA/Capacitor). */
export function IosInstallHint() {
  const [visible, setVisible] = useState(() => shouldShowIosInstallHint());
  if (!visible) return null;

  const handleDismiss = () => {
    dismissIosInstallHint();
    setVisible(false);
  };

  return (
    <div className="bg-[#EEF4FF] border border-blue-200/70 rounded-[20px] p-4 flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-white text-[#2563EB] flex items-center justify-center shrink-0 shadow-xs mt-0.5">
        <Smartphone className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0 space-y-1">
        <p className="text-xs font-bold text-slate-900">Pasang di Layar Utama iPhone / iPad</p>
        <p className="text-[11px] text-slate-600 leading-relaxed">
          Buka menu <Share className="inline w-3 h-3 text-[#2563EB] mx-0.5 -mt-0.5" aria-hidden />
          <span className="font-semibold">Bagikan</span> di Safari, lalu pilih{' '}
          <PlusSquare className="inline w-3 h-3 text-[#2563EB] mx-0.5 -mt-0.5" aria-hidden />
          <span className="font-semibold">Tambah ke Layar Utama</span> agar tampil penuh seperti aplikasi.
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Tutup panduan pasang iPhone"
        className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white/70 shrink-0 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
