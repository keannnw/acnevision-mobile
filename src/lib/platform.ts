import { Capacitor } from '@capacitor/core';

type NavigatorWithStandalone = Navigator & { standalone?: boolean };

const IOS_HINT_DISMISSED_KEY = 'acnevision_ios_pwa_dismissed';

/** Detect iPhone, iPad, iPod, or iPadOS Safari reporting Macintosh with touch points. */
export function isIosUserAgent(userAgent: string, maxTouchPoints = 0, platform = ''): boolean {
  if (/iPad|iPhone|iPod/i.test(userAgent)) return true;
  if (/Mac/i.test(platform || userAgent) && maxTouchPoints > 1) return true;
  return false;
}

/** Whether the current browser or WebView is running on iOS / iPadOS. */
export function isIosPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return isIosUserAgent(
    navigator.userAgent ?? '',
    navigator.maxTouchPoints ?? 0,
    navigator.platform ?? '',
  );
}

/** Whether the app is currently hosted inside a native Capacitor shell (Android or iOS). */
export function isNativeCapacitor(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/** Whether the web app is already running as an installed Home Screen / standalone PWA. */
export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as NavigatorWithStandalone;
  if (nav.standalone === true) return true;
  try {
    return window.matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;
  }
}

/** True only when opened in mobile Safari / iOS browser outside standalone PWA and native wrapper. */
export function shouldShowIosInstallHint(): boolean {
  if (!isIosPlatform() || isNativeCapacitor() || isStandalonePwa()) return false;
  try {
    return localStorage.getItem(IOS_HINT_DISMISSED_KEY) !== '1';
  } catch {
    return true;
  }
}

/** Persist dismissal of the Safari Add-to-Home-Screen hint. */
export function dismissIosInstallHint(): void {
  try {
    localStorage.setItem(IOS_HINT_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage restriction errors in private browsing
  }
}

/** Resolve OAuth redirect URL (supports optional native custom URL scheme via VITE_OAUTH_REDIRECT_URL). */
export function getOAuthRedirectUrl(path = '', overrideBase?: string): string {
  const configured = (overrideBase ?? import.meta.env.VITE_OAUTH_REDIRECT_URL ?? '').trim();
  const base = (configured || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  if (!base) return path || '/';
  const normalizedPath = path && !path.startsWith('/') ? `/${path}` : path;
  return `${base}${normalizedPath}`;
}
