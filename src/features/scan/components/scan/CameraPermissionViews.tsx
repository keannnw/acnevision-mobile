import { ArrowLeft, ImageUp, Info, ScanFace, Sun, Zap } from 'lucide-react';
import { Modal } from '../../../../app/components/ui';

interface CameraConsentViewProps {
  onBack: () => void;
  onAllowCamera: () => void;
  onPickGallery: () => void;
}

/** Pre-permission explanation screen matching "Izin kamera" design (181118). */
export function CameraConsentView({ onBack, onAllowCamera, onPickGallery }: CameraConsentViewProps) {
  return (
    <div className="flex-1 flex flex-col justify-between bg-white text-slate-900 overflow-y-auto">
      <div className="px-5 pt-4 pb-6 space-y-5">
        {/* Top Bar */}
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Kembali"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>
          <h1 className="text-[17px] font-bold text-slate-900">Akses kamera</h1>
        </div>

        {/* Hero Card */}
        <div className="bg-[#EEF4FF] rounded-[24px] p-5 space-y-3 border border-blue-100/70">
          <div className="w-11 h-11 rounded-2xl bg-white text-[#2563EB] flex items-center justify-center shadow-xs">
            <ScanFace className="w-6 h-6 stroke-[2]" />
          </div>
          <h2 className="text-[22px] font-extrabold text-slate-900 leading-snug tracking-tight">
            Satu foto untuk memahami kulitmu.
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Izinkan kamera agar kamu bisa mengambil foto wajah untuk dianalisis.
          </p>
        </div>

        {/* Privacy Guarantees */}
        <div className="space-y-4 px-1 pt-1">
          <div>
            <h3 className="text-xs font-bold text-slate-900">Hanya saat kamu memindai</h3>
            <p className="text-xs text-slate-500 mt-0.5">Kamera tidak berjalan di latar belakang.</p>
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900">Tidak otomatis disimpan</h3>
            <p className="text-xs text-slate-500 mt-0.5">Persetujuan penyimpanan foto diminta terpisah.</p>
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-900">Tetap bisa lewat galeri</h3>
            <p className="text-xs text-slate-500 mt-0.5">Pilih satu foto tanpa membuka kamera.</p>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="px-5 pb-6 space-y-2.5">
        <p className="text-[11px] text-slate-400 text-center pb-1">
          Izin perangkat akan diminta setelah kamu melanjutkan.
        </p>
        <button
          onClick={onAllowCamera}
          className="w-full bg-[#2563EB] hover:bg-blue-700 active:scale-[0.99] text-white font-semibold text-sm py-3.5 rounded-2xl shadow-lg shadow-blue-500/20 transition-all"
        >
          Izinkan kamera
        </button>
        <button
          onClick={onPickGallery}
          className="w-full bg-[#EEF4FF] hover:bg-blue-100/80 text-[#2563EB] font-semibold text-sm py-3.5 rounded-2xl transition-colors"
        >
          Pilih dari galeri
        </button>
        <button
          onClick={onBack}
          className="w-full text-slate-500 hover:text-slate-800 text-xs font-medium py-2 transition-colors"
        >
          Nanti saja
        </button>
      </div>
    </div>
  );
}

interface CameraDeniedViewProps {
  onBack: () => void;
  onRetryCamera: () => void;
  onPickGallery: () => void;
  onGoHome: () => void;
}

/** Camera permission denied screen matching "Izin kamera ditolak" design (181111). */
export function CameraDeniedView({ onBack, onRetryCamera, onPickGallery, onGoHome }: CameraDeniedViewProps) {
  return (
    <div className="flex-1 flex flex-col justify-between bg-white text-slate-900 overflow-y-auto">
      <div className="px-5 pt-4 pb-6 space-y-5">
        {/* Top Bar */}
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Kembali"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>
          <h1 className="text-[17px] font-bold text-slate-900">Akses kamera</h1>
        </div>

        {/* Amber Warning Card */}
        <div className="bg-[#FEF3C7]/70 rounded-[24px] p-5 space-y-2.5 border border-amber-200/60">
          <div className="w-9 h-9 rounded-full border border-amber-600/40 text-amber-700 flex items-center justify-center">
            <Info className="w-4 h-4" />
          </div>
          <h2 className="text-[22px] font-extrabold text-slate-900 leading-snug tracking-tight">
            Kamera belum bisa digunakan
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Izin kamera tidak diberikan. Kamu tetap bisa menganalisis foto dari galeri.
          </p>
        </div>

        {/* Instructions */}
        <div className="space-y-2 px-1">
          <h3 className="text-sm font-bold text-slate-900">Aktifkan lewat pengaturan</h3>
          <ol className="text-xs text-slate-500 space-y-1.5 list-decimal list-inside">
            <li>Buka Pengaturan perangkat (atau ikon aA / kamera di bilah alamat Safari jika lewat browser).</li>
            <li>Pilih AcneVision AI (atau Pengaturan Situs Web) &rarr; Izin.</li>
            <li>Aktifkan izin Kamera, lalu muat ulang halaman.</li>
          </ol>
        </div>

        {/* Privacy Control Note */}
        <div className="bg-[#EEF4FF] rounded-[20px] p-4 space-y-1 border border-blue-100/60">
          <p className="text-xs font-bold text-[#2563EB]">Kamu tetap memegang kendali</p>
          <p className="text-xs text-slate-600 leading-relaxed">
            Memberi izin kamera bukan berarti menyetujui penyimpanan foto.
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="px-5 pb-6 space-y-2.5">
        <button
          onClick={onRetryCamera}
          className="w-full bg-[#2563EB] hover:bg-blue-700 active:scale-[0.99] text-white font-semibold text-sm py-3.5 rounded-2xl shadow-lg shadow-blue-500/20 transition-all"
        >
          Coba aktifkan kamera lagi
        </button>
        <button
          onClick={onPickGallery}
          className="w-full bg-[#EEF4FF] hover:bg-blue-100/80 text-[#2563EB] font-semibold text-sm py-3.5 rounded-2xl transition-colors"
        >
          Pilih dari galeri
        </button>
        <button
          onClick={onGoHome}
          className="w-full text-slate-500 hover:text-slate-800 text-xs font-medium py-2 transition-colors"
        >
          Kembali ke beranda
        </button>
      </div>
    </div>
  );
}

interface UploadPermissionModalProps {
  onAllow: () => void;
  onCancel: () => void;
}

/** Pre-permission explanation before opening the OS media/gallery picker. */
export function UploadPermissionModal({ onAllow, onCancel }: UploadPermissionModalProps) {
  return (
    <Modal title="Izin Akses Galeri Foto" onClose={onCancel}>
      <div className="space-y-4">
        <div className="bg-[#EEF4FF] rounded-2xl p-4 flex items-start gap-3 border border-blue-100/70">
          <div className="w-10 h-10 rounded-xl bg-white text-[#2563EB] flex items-center justify-center shrink-0 shadow-xs">
            <ImageUp className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-900">Hanya foto yang kamu pilih</p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              AcneVision AI meminta izin membaca media perangkat agar kamu dapat memilih satu foto wajah dari galeri. Aplikasi tidak memindai atau mengunggah galeri lain di latar belakang.
            </p>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs py-3 rounded-xl transition-colors"
          >
            Nanti saja
          </button>
          <button
            type="button"
            onClick={onAllow}
            className="flex-1 bg-[#2563EB] hover:bg-blue-700 text-white font-semibold text-xs py-3 rounded-xl transition-colors"
          >
            Izinkan &amp; pilih foto
          </button>
        </div>
      </div>
    </Modal>
  );
}

interface FlashPermissionModalProps {
  isFrontCamera: boolean;
  onAllow: () => void;
  onCancel: () => void;
}

/** Explanation & consent dialog before activating front-screen brightness flash or rear camera LED torch. */
export function FlashPermissionModal({ isFrontCamera, onAllow, onCancel }: FlashPermissionModalProps) {
  return (
    <Modal title={isFrontCamera ? 'Izin Flash Layar Depan' : 'Izin Lampu Flash Kamera'} onClose={onCancel}>
      <div className="space-y-4">
        <div className="bg-amber-50 rounded-2xl p-4 flex items-start gap-3 border border-amber-200/70">
          <div className="w-10 h-10 rounded-xl bg-white text-amber-600 flex items-center justify-center shrink-0 shadow-xs">
            {isFrontCamera ? <Sun className="w-5 h-5" /> : <Zap className="w-5 h-5" />}
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold text-slate-900">
              {isFrontCamera ? 'Layar putih terang & kecerahan maksimal' : 'Aktifkan lampu LED kamera belakang'}
            </p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {isFrontCamera
                ? 'Saat kamu menekan Ambil Foto, layar akan berubah putih penuh dan tingkat kecerahan HP dinaikkan maksimal sesaat seperti flash sungguhan, lalu dikembalikan seperti semula setelah foto terambil.'
                : 'Izinkan aplikasi mengendalikan lampu flash kamera belakang untuk membantu pencahayaan wajah di tempat redup.'}
            </p>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs py-3 rounded-xl transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onAllow}
            className="flex-1 bg-[#2563EB] hover:bg-blue-700 text-white font-semibold text-xs py-3 rounded-xl transition-colors"
          >
            Izinkan &amp; aktifkan
          </button>
        </div>
      </div>
    </Modal>
  );
}
