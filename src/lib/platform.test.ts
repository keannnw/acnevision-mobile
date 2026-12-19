import { afterEach, describe, expect, it, vi } from 'vitest';
import { getOAuthRedirectUrl, isIosUserAgent, shouldShowIosInstallHint } from './platform';

describe('isIosUserAgent', () => {
  it('detects iPhone, iPad, iPod, and iPadOS desktop-mode user agents', () => {
    expect(isIosUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(true);
    expect(isIosUserAgent('Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X)')).toBe(true);
    expect(isIosUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5, 'MacIntel')).toBe(true);
  });

  it('does not flag Android, Windows, or desktop macOS without touch points', () => {
    expect(isIosUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe(false);
    expect(isIosUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(false);
    expect(isIosUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0, 'MacIntel')).toBe(false);
  });
});

describe('getOAuthRedirectUrl', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses explicit native custom URL scheme when configured', () => {
    expect(getOAuthRedirectUrl('', 'com.acnevision.mobile://auth/callback')).toBe(
      'com.acnevision.mobile://auth/callback',
    );
    expect(getOAuthRedirectUrl('/update-password', 'https://app.acnevision.id/')).toBe(
      'https://app.acnevision.id/update-password',
    );
  });

  it('falls back to window.location.origin when no override is configured', () => {
    vi.stubGlobal('window', { location: { origin: 'https://acnevision.vercel.app' } });
    expect(getOAuthRedirectUrl('/login', '')).toBe('https://acnevision.vercel.app/login');
  });
});

describe('shouldShowIosInstallHint', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns true in non-standalone iOS browser unless dismissed', () => {
    vi.stubGlobal('navigator', { userAgent: 'iPhone', maxTouchPoints: 5, platform: 'iPhone' });
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('localStorage', { getItem: () => null });
    expect(shouldShowIosInstallHint()).toBe(true);

    vi.stubGlobal('localStorage', { getItem: () => '1' });
    expect(shouldShowIosInstallHint()).toBe(false);
  });

  it('returns false when running as installed standalone iOS PWA', () => {
    vi.stubGlobal('navigator', {
      userAgent: 'iPhone',
      maxTouchPoints: 5,
      platform: 'iPhone',
      standalone: true,
    });
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    expect(shouldShowIosInstallHint()).toBe(false);
  });
});
