import logo96 from '../../../shared/assets/images/logo-96.png';
import logo192 from '../../../shared/assets/images/logo-192.png';

/** Centered brand logo shown during initial auth hydration and lazy-route suspense without loading text. */
export function AppSplashLoader() {
  return (
    <div
      role="status"
      aria-label="AcneVision AI"
      className="flex-1 min-h-dvh w-full bg-white flex items-center justify-center p-6"
    >
      <img
        src={logo192}
        srcSet={`${logo96} 96w, ${logo192} 192w`}
        sizes="88px"
        alt="AcneVision AI"
        width={88}
        height={88}
        decoding="async"
        className="w-[88px] h-[88px] object-contain animate-pulse"
      />
    </div>
  );
}
