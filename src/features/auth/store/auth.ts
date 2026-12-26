import { create } from 'zustand';
import { ApiRequestError, type Me } from '@acnevision/shared';
import { api, mock, supabase } from '../../../shared/lib/runtime';
import { useScan } from '../../scan/store/scan';

interface AuthState {
  user: Me | null;
  ready: boolean;
  init: () => Promise<void>;
  login: (email: string, password: string) => Promise<Me>;
  register: (email: string, password: string, fullName: string) => Promise<Me | null>;
  resetPassword: (email: string) => Promise<void>;
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<void>;
  changePassword: (email: string, currentPassword: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: Me) => void;
}

function authError(message: string, code = 'UNAUTHORIZED') {
  return new ApiRequestError(code, message);
}

let listening = false;

export const useAuth = create<AuthState>((set) => ({
  user: null,
  ready: false,

  async init() {
    try {
      if (mock) {
        set({ user: mock.auth.current() });
      } else if (supabase) {
        const { data } = await supabase.auth.getSession();
        set({ user: data.session ? await api.getMe() : null });
        if (!listening) {
          listening = true;
          supabase.auth.onAuthStateChange((_e, session) => {
            // Never await Supabase calls inside this callback: api.getMe() reads the session and would deadlock on
            // the auth lock, which made sign-in fail with a bogus "wrong password" until app data was cleared.
            setTimeout(() => {
              if (!session) useScan.getState().reset();
              void (async () => {
                set({ user: session ? await api.getMe().catch(() => null) : null });
              })();
            }, 0);
          });
        }
      }
    } catch {
      set({ user: null });
    } finally {
      set({ ready: true });
    }
  },

  async login(email, password) {
    if (mock) {
      const me = await mock.auth.login(email, password);
      set({ user: me });
      return me;
    }
    if (!supabase) throw authError('Supabase belum dikonfigurasi.', 'INTERNAL_ERROR');
    // Drop any leftover local session first (expired/rotated refresh token from an earlier run). Clearing app data used to be
    // the only way to get rid of it. Local scope only: no network call, other devices stay signed in.
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      // Only a genuine credential failure may say "wrong password"; every other 4xx/5xx shows what Supabase really said.
      const wrongCredentials = error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message);
      if (wrongCredentials) throw authError('Email atau password salah.');
      if (error.code === 'email_not_confirmed' || /email not confirmed/i.test(error.message)) throw authError('Email belum dikonfirmasi. Cek kotak masuk emailmu.', 'EMAIL_NOT_CONFIRMED');
      const reason = error.status ? `${error.message} (kode ${error.status}${error.code ? `, ${error.code}` : ''})` : 'Periksa koneksi lalu coba lagi.';
      throw new ApiRequestError('NETWORK_ERROR', `Tidak dapat masuk saat ini. ${reason}`, error.status ?? 0);
    }
    try {
      const me = await api.getMe();
      set({ user: me });
      return me;
    } catch (err) {
      // Credentials were right but the profile could not be loaded: leave no half-signed-in session behind.
      await supabase.auth.signOut().catch(() => {});
      throw new ApiRequestError('PROFILE_ERROR', err instanceof ApiRequestError && err.status === 403 ? err.message : 'Berhasil masuk, tetapi profil gagal dimuat. Coba lagi.', 0);
    }
  },

  async register(email, password, fullName) {
    if (mock) {
      const me = await mock.auth.register(email, password, fullName);
      set({ user: me });
      return me;
    }
    if (!supabase) throw authError('Supabase belum dikonfigurasi.', 'INTERNAL_ERROR');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    if (error) throw authError(error.message, 'VALIDATION_ERROR');
    // With email confirmation on, Supabase answers an already-registered address with a fake user that has no identities
    // (and sends no email) instead of an error. Without this check the form would say "check your inbox" for nothing.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw authError('Email sudah terdaftar.', 'VALIDATION_ERROR');
    }
    if (!data.session) return null; // email confirmation required
    const me = await api.getMe();
    set({ user: me });
    return me;
  },

  /** Sends a one-time code by email (no link, so it works inside the installed app). */
  async resetPassword(email) {
    if (mock) return; // demo: pretend a code was sent
    if (!supabase) throw authError('Supabase belum dikonfigurasi.', 'INTERNAL_ERROR');
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) throw authError(error.message, 'INTERNAL_ERROR');
  },

  /** Verifies the emailed code (this opens a short recovery session), sets the new password, then signs out. */
  async confirmPasswordReset(email, code, newPassword) {
    if (mock) return; // demo: any code works
    if (!supabase) throw authError('Supabase belum dikonfigurasi.', 'INTERNAL_ERROR');
    const verified = await supabase.auth.verifyOtp({ email, token: code, type: 'recovery' });
    if (verified.error) throw authError('Kode salah atau sudah kedaluwarsa. Minta kode baru lalu coba lagi.', 'VALIDATION_ERROR');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      await supabase.auth.signOut().catch(() => {});
      throw authError(error.message, 'VALIDATION_ERROR');
    }
    await supabase.auth.signOut().catch(() => {});
    set({ user: null });
  },

  /** Signed-in password change: re-checks the current password first, then sets the new one. */
  async changePassword(email, currentPassword, newPassword) {
    if (mock) return;
    if (!supabase) throw authError('Supabase belum dikonfigurasi.', 'INTERNAL_ERROR');
    const check = await supabase.auth.signInWithPassword({ email, password: currentPassword });
    if (check.error) throw authError('Kata sandi saat ini salah.', 'VALIDATION_ERROR');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw authError(error.message, 'VALIDATION_ERROR');
  },

  async logout() {
    try {
      if (mock) mock.auth.logout();
      else await supabase?.auth.signOut();
    } finally {
      // The analysis and its photo belong to the signed-in user: drop them (memory and sessionStorage) on logout,
      // even if the sign-out request itself failed (offline), so the UI never stays signed in.
      useScan.getState().reset();
      set({ user: null });
    }
  },

  setUser: (user) => set({ user }),
}));
