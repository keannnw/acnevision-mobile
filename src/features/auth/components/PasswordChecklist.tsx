import { Check, Circle } from 'lucide-react';
import { COPY } from '@acnevision/shared';
import { getPasswordRulesStatus } from '../lib/authForm';

const c = COPY.auth;

/** Live check for all new-password complexity rules: neutral until met, then a calm blue tick. */
export function PasswordChecklist({ password }: { password: string }) {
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
