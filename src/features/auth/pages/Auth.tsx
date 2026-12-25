import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Circle, Eye, EyeOff, Loader2, Lock, Mail, User, type LucideIcon } from 'lucide-react';
import { ApiRequestError, COPY } from '@acnevision/shared';
import { useAuth } from '../store/auth';
import { USE_MOCK } from '../../../shared/lib/runtime';
import { authPath, DEFAULT_AFTER_LOGIN, safeRedirect } from '../lib/redirect';
import {
  getPasswordRulesStatus, validateEmail, validateLoginPassword, validateName, validateNewPassword,
} from '../lib/authForm';
import { ErrorBox } from '../../../app/components/ui';

type Mode = 'login' | 'register';
type FieldName = 'name' | 'email' | 'password';
type FieldErrors = Partial<Record<FieldName, string>>;

const c = COPY.auth;

/** Admins always land on /admin; everyone else goes to the requested destination or the default page. */
function destinationFor(role: string | undefined, redirectTo: string | null): string {
  if (role === 'admin') return '/admin';
  return redirectTo ?? DEFAULT_AFTER_LOGIN;
}

function useRedirectTo(): string | null {
  const [params] = useSearchParams();
  return safeRedirect(params.get('redirectTo'));
}

function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="w-full px-5 py-4">
      <div className="space-y-4">{children}</div>
    </div>
  );
}

/** Clean mobile container for auth pages */
function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="w-full px-5 py-4">
      <div className="space-y-4">{children}</div>
    </div>
  );
}

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  hint?: ReactNode;
  icon: LucideIcon;
  inputMode?: 'email' | 'text' | 'numeric';
  inputRef: RefObject<HTMLInputElement>;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  /** Right side of the label row, e.g. a "forgot password" link. */
  labelAside?: ReactNode;
  /** Inside the input, right edge, e.g. the show/hide button. */
  trailing?: ReactNode;
}

/** Label tied to its input; the message line is always mounted so screen readers announce changes (aria-live). */
function Field({
  id, label, value, onChange, onBlur, error, hint, icon: Icon, inputRef, type = 'text', inputMode, autoComplete, placeholder, labelAside, trailing,
}: FieldProps) {
  const msgId = `${id}-msg`;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-label-md text-ink-900">{label}</label>
        {labelAside}
      </div>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-500" aria-hidden />
        <input
          ref={inputRef}
          id={id}
          type={type}
          inputMode={inputMode}
          autoCapitalize={type === 'email' ? 'none' : undefined}
          spellCheck={type === 'email' ? false : undefined}
          value={value}
          autoComplete={autoComplete}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={msgId}
          className={`input py-3 pl-11 text-base ${trailing ? 'pr-12' : 'pr-3'} ${error ? 'border-danger' : ''}`}
        />
        {trailing}
      </div>
      <p id={msgId} aria-live="polite" className={`mt-1.5 min-h-[1.125rem] text-body-sm ${error ? 'text-danger' : 'text-ink-500'}`}>
        {error ?? hint}
      </p>
    </div>
  );
}

const SAMPLE_ACCOUNTS = {
  user: { email: 'demo@acnevision.test', password: 'demo12345' },
  admin: { email: 'admin@acnevision.test', password: 'admin12345' },
} as const;

/** Dev only: import.meta.env.DEV is false in production builds, so the sample credentials never ship. */
function SampleAccounts({ onFill }: { onFill: (account: { email: string; password: string }) => void }) {
  if (!USE_MOCK || !import.meta.env.DEV) return null;
  const btn = 'rounded px-1 text-body-sm text-ink-500 underline-offset-2 transition-colors hover:text-primary-700 hover:underline';
  return (
    <p className="flex justify-center gap-4">
      <button type="button" className={btn} onClick={() => onFill(SAMPLE_ACCOUNTS.user)}>{c.sample.user}</button>
      <button type="button" className={btn} onClick={() => onFill(SAMPLE_ACCOUNTS.admin)}>{c.sample.admin}</button>
    </p>
  );
}

/** Live check for all new-password complexity rules: neutral until met, then a calm blue tick. */
function PasswordChecklist({ password }: { password: string }) {
  const status = getPasswordRulesStatus(password);
  const rules = [
    { key: 'minLength', label: c.fields.passwordRules.minLength, met: status.minLength },
    { key: 'uppercase', label: c.fields.passwordRules.uppercase, met: status.uppercase },
    { key: 'number', label: c.fields.passwordRules.number, met: status.number },
    { key: 'special', label: c.fields.passwordRules.special, met: status.special },
  ];
  return (
    <ul className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2">
      {rules.map((rule) => {
        const Icon = rule.met ? Check : Circle;
        return (
          <li
            key={rule.key}
            className={`inline-flex items-center gap-1.5 text-[11px] transition-colors duration-200 ${
              rule.met ? 'text-primary-700 font-medium' : 'text-ink-500'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{rule.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

function SubmitLabel({ busy, label, busyLabel }: { busy: boolean; label: string; busyLabel: string }) {
  return busy ? (
    <>
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      {busyLabel}
    </>
  ) : (
    <>{label}</>
  );
}

function ModeTabs({ mode, redirectTo }: { mode: Mode; redirectTo: string | null }) {
  const tab = (target: Mode) => {
    const active = target === mode;
    return (
      <Link
        to={authPath(target === 'login' ? '/login' : '/register', redirectTo)}
        replace
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-11 items-center justify-center rounded-[10px] px-4 text-center text-label-md transition-[color,background-color,box-shadow,transform] duration-200 motion-safe:active:scale-[0.97] ${
          active ? 'bg-white text-primary-700 shadow-card' : 'text-ink-600 hover:text-ink-900'
        }`}
      >
        {c[target].tab}
      </Link>
    );
  };
  return (
    <nav aria-label={c.tabsLabel} className="grid grid-cols-2 gap-1 rounded-btn bg-tint p-1">
      {tab('login')}
      {tab('register')}
    </nav>
  );
}

function AuthForm({ mode, redirectTo }: { mode: Mode; redirectTo: string | null }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const isRegister = mode === 'register';
  const copy = c[mode];

  const [values, setValues] = useState<Record<FieldName, string>>({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);

  const refs: Record<FieldName, RefObject<HTMLInputElement>> = {
    name: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
  };
  const fields: FieldName[] = isRegister ? ['name', 'email', 'password'] : ['email', 'password'];
  const validators: Record<FieldName, (v: string) => string | null> = {
    name: validateName,
    email: validateEmail,
    password: isRegister ? validateNewPassword : validateLoginPassword,
  };

  const setError = (f: FieldName, message: string | null) =>
    setErrors((prev) => ({ ...prev, [f]: message ?? undefined }));

  function change(f: FieldName, value: string) {
    setValues((prev) => ({ ...prev, [f]: value }));
    setFormError(null);
    // Once a field showed an error, re-check while typing so the message disappears as soon as it is fixed.
    if (errors[f]) setError(f, validators[f](value));
  }

  // Do not scold untouched fields: only check on blur when there is something to check.
  function blur(f: FieldName) {
    if (values[f]) setError(f, validators[f](values[f]));
  }

  // Focus the first field on arrival (the form remounts per mode, so this also runs after switching tabs).
  useEffect(() => { refs[fields[0]].current?.focus(); }, []);

  function fail(err: unknown) {
    if (!(err instanceof ApiRequestError)) {
      setFormError(c.errors.generic);
    } else if (!isRegister && (err.status === 401 || err.code === 'UNAUTHORIZED')) {
      // One message for "wrong password" and "unknown email", so the form never reveals who has an account.
      setFormError(c.errors.invalidCredentials);
      refs.password.current?.focus();
    } else if (isRegister && /terdaftar|already|registered/i.test(err.message)) {
      setError('email', c.errors.emailTaken);
      refs.email.current?.focus();
    } else if (isRegister && err.code === 'VALIDATION_ERROR' && err.message) {
      setFormError(err.message);
    } else {
      setFormError(c.errors.generic);
    }
    setBusy(false);
  }

  function fillSample(account: { email: string; password: string }) {
    setValues((prev) => ({ ...prev, ...account }));
    setErrors({});
    setFormError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setFormError(null);

    const next: FieldErrors = {};
    for (const f of fields) {
      const message = validators[f](values[f]);
      if (message) next[f] = message;
    }
    setErrors(next);
    const firstInvalid = fields.find((f) => next[f]);
    if (firstInvalid) {
      refs[firstInvalid].current?.focus();
      return;
    }

    setBusy(true);
    const email = values.email.trim();
    try {
      if (isRegister) {
        const me = await register(email, values.password, values.name.trim());
        if (me) navigate(destinationFor(me.role, redirectTo), { replace: true });
        else { setConfirmEmail(email); setBusy(false); }
      } else {
        const me = await login(email, values.password);
        navigate(destinationFor(me.role, redirectTo), { replace: true });
      }
    } catch (err) {
      fail(err);
    }
  }

  if (confirmEmail) {
    return (
      <AuthCard>
        <div className="space-y-2 text-center">
          <h1>{c.confirmTitle}</h1>
          <p>{c.confirmText} <b className="break-all text-ink-900">{confirmEmail}</b>.</p>
        </div>
        <Link to={authPath('/login', redirectTo)} className="btn-primary w-full py-3">{c.confirmAction}</Link>
      </AuthCard>
    );
  }

  const otherPath = authPath(isRegister ? '/login' : '/register', redirectTo);
  return (
    <AuthShell>
      <ModeTabs mode={mode} redirectTo={redirectTo} />

      <header className="space-y-2">
        <h1>{copy.title}</h1>
        <p>{copy.lead}</p>
      </header>

      <form onSubmit={submit} noValidate className="space-y-2">
        {isRegister && (
          <Field
            id="name" label={c.fields.name} icon={User} inputRef={refs.name} autoComplete="name"
            placeholder={c.fields.namePlaceholder} value={values.name} error={errors.name}
            onChange={(v) => change('name', v)} onBlur={() => blur('name')}
          />
        )}
        <Field
          id="email" label={c.fields.email} icon={Mail} inputRef={refs.email} type="email" inputMode="email" autoComplete="email"
          placeholder={c.fields.emailPlaceholder} value={values.email} error={errors.email}
          onChange={(v) => change('email', v)} onBlur={() => blur('email')}
        />
        <Field
          id="password" label={c.fields.password} icon={Lock} inputRef={refs.password}
          type={showPassword ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'}
          placeholder={c.fields.passwordPlaceholder} value={values.password} error={errors.password}
          hint={isRegister ? <PasswordChecklist password={values.password} /> : undefined}
          onChange={(v) => change('password', v)} onBlur={() => blur('password')}
          labelAside={!isRegister && (
            <Link to="/reset-password" className="-my-2 inline-flex min-h-11 items-center rounded text-label-sm text-primary-600 hover:text-primary-700 hover:underline">
              {c.fields.forgot}
            </Link>
          )}
          trailing={(
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? c.fields.hide : c.fields.show}
              className="absolute right-0.5 top-1/2 flex h-[42px] w-11 -translate-y-1/2 items-center justify-center rounded-control text-ink-500 transition-colors hover:bg-tint hover:text-ink-900"
            >
              {showPassword ? <EyeOff className="h-[18px] w-[18px]" aria-hidden /> : <Eye className="h-[18px] w-[18px]" aria-hidden />}
            </button>
          )}
        />

        {formError && <ErrorBox message={formError} />}

        <button type="submit" className="btn-primary w-full py-3 text-base" disabled={busy} aria-busy={busy}>
          <SubmitLabel busy={busy} label={copy.submit} busyLabel={copy.submitting} />
        </button>
      </form>

      <p className="text-center">
        {copy.switchPrompt}{' '}
        <Link to={otherPath} replace className="font-semibold text-primary-600 hover:text-primary-700 hover:underline">{copy.switchAction}</Link>
      </p>

      <div className="space-y-3 border-t border-border pt-5 text-center">
        <Link to="/scan" className="inline-flex min-h-11 items-center rounded px-2 text-label-md text-ink-600 transition-colors hover:text-primary-700 hover:underline">
          {c.skip}
        </Link>
        {!isRegister && <SampleAccounts onFill={fillSample} />}
      </div>
    </AuthShell>
  );
}

function AuthPage({ mode }: { mode: Mode }) {
  const { user } = useAuth();
  const redirectTo = useRedirectTo();
  // Already signed in: skip the form. A carried destination still wins over the default page.
  if (user) return <Navigate to={destinationFor(user.role, redirectTo)} replace />;
  return <AuthForm key={mode} mode={mode} redirectTo={redirectTo} />;
}

export function Login() { return <AuthPage mode="login" />; }
export function Register() { return <AuthPage mode="register" />; }

/** Two steps in one page: email -> 6-digit code from the email + new password. No link, so it works inside the app. */
export function ResetPassword() {
  const { resetPassword, confirmPasswordReset } = useAuth();
  const [step, setStep] = useState<'email' | 'code' | 'done'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; code?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);

  const fail = (err: unknown) => setFormError(err instanceof ApiRequestError && err.message ? err.message : c.errors.generic);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    if (busy) return;
    setFormError(null); setResent(false);
    const message = validateEmail(email);
    setErrors({ email: message ?? undefined });
    if (message) { emailRef.current?.focus(); return; }
    setBusy(true);
    try {
      await resetPassword(email.trim());
      setStep('code');
      if (e === undefined) setResent(true);
    } catch (err) { fail(err); }
    finally { setBusy(false); }
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    const codeError = /^\d{6,8}$/.test(code.trim()) ? undefined : c.reset.codeInvalid;
    const pwError = validateNewPassword(password) ?? undefined;
    setErrors({ code: codeError, password: pwError });
    if (codeError) { codeRef.current?.focus(); return; }
    if (pwError) { pwRef.current?.focus(); return; }
    setBusy(true);
    try {
      await confirmPasswordReset(email.trim(), code.trim(), password);
      setStep('done');
    } catch (err) { fail(err); }
    finally { setBusy(false); }
  }

  return (
    <AuthCard>
      <header className="space-y-2">
        <h1>{step === 'done' ? c.reset.doneTitle : c.reset.title}</h1>
        {step === 'email' && <p>{c.reset.lead}</p>}
        {step === 'code' && <p>{c.reset.codeLead(email.trim())}</p>}
      </header>

      {step === 'email' && (
        <form onSubmit={sendCode} noValidate className="space-y-2">
          <Field
            id="email" label={c.fields.email} icon={Mail} inputRef={emailRef} type="email" autoComplete="email"
            placeholder={c.fields.emailPlaceholder} value={email} error={errors.email}
            onChange={(v) => { setEmail(v); setFormError(null); if (errors.email) setErrors({ email: validateEmail(v) ?? undefined }); }}
            onBlur={() => { if (email) setErrors({ email: validateEmail(email) ?? undefined }); }}
          />
          {formError && <ErrorBox message={formError} />}
          <button type="submit" className="btn-primary w-full py-3 text-base" disabled={busy} aria-busy={busy}>
            <SubmitLabel busy={busy} label={c.reset.submit} busyLabel={c.reset.submitting} />
          </button>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={confirm} noValidate className="space-y-2">
          <Field
            id="reset-code" label={c.reset.codeLabel} icon={Lock} inputRef={codeRef} type="text" inputMode="numeric"
            autoComplete="one-time-code" placeholder={c.reset.codePlaceholder} value={code} error={errors.code}
            onChange={(v) => { setCode(v.replace(/\D/g, '').slice(0, 8)); setFormError(null); setErrors((x) => ({ ...x, code: undefined })); }}
          />
          <Field
            id="new-password" label={c.reset.newPassword} icon={Lock} inputRef={pwRef}
            type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder={c.fields.passwordPlaceholder}
            value={password} error={errors.password} hint={<PasswordChecklist password={password} />}
            onChange={(v) => { setPassword(v); setFormError(null); if (errors.password) setErrors((x) => ({ ...x, password: validateNewPassword(v) ?? undefined })); }}
            trailing={(
              <button
                type="button"
                onClick={() => setShowPassword((x) => !x)}
                aria-label={showPassword ? c.fields.hide : c.fields.show}
                className="absolute right-0.5 top-1/2 flex h-[42px] w-11 -translate-y-1/2 items-center justify-center rounded-control text-ink-500 transition-colors hover:bg-tint hover:text-ink-900"
              >
                {showPassword ? <EyeOff className="h-[18px] w-[18px]" aria-hidden /> : <Eye className="h-[18px] w-[18px]" aria-hidden />}
              </button>
            )}
          />
          {resent && <p role="status" className="text-label-sm text-ink-600">{c.reset.resent}</p>}
          {formError && <ErrorBox message={formError} />}
          <button type="submit" className="btn-primary w-full py-3 text-base" disabled={busy} aria-busy={busy}>
            <SubmitLabel busy={busy} label={c.updatePassword.submit} busyLabel={c.updatePassword.submitting} />
          </button>
          <div className="flex items-center justify-between gap-3 pt-1 text-label-sm">
            <button type="button" className="font-semibold text-primary-600 hover:underline disabled:opacity-60" disabled={busy} onClick={() => void sendCode()}>
              {c.reset.resend}
            </button>
            <button type="button" className="text-ink-600 hover:underline" onClick={() => { setStep('email'); setCode(''); setPassword(''); setErrors({}); setFormError(null); }}>
              {c.reset.changeEmail}
            </button>
          </div>
        </form>
      )}

      {step === 'done' && (
        <div className="space-y-4">
          <p role="status" className="text-body-md text-ink-700">{c.reset.done}</p>
          <Link to="/login" className="btn-primary w-full py-3">{c.reset.doneAction}</Link>
        </div>
      )}

      {step !== 'done' && (
        <p className="text-center">
          <Link to="/login" className="font-semibold text-primary-600 hover:text-primary-700 hover:underline">{c.reset.back}</Link>
        </p>
      )}
    </AuthCard>
  );
}
