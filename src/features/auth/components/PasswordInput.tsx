import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>;

/** Password field with a show/hide toggle. Defined at module level so typing never remounts the input. */
export function PasswordInput(props: Props) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={shown ? 'text' : 'password'} className="input pr-11" />
      <button
        type="button"
        // preventDefault on mouse/touch down keeps focus (and the mobile keyboard) on the input while toggling.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
        aria-pressed={shown}
        className="absolute right-0.5 top-1/2 flex h-[42px] w-11 -translate-y-1/2 items-center justify-center rounded-control text-ink-500 transition-colors hover:bg-tint hover:text-ink-900"
      >
        {shown ? <EyeOff className="h-[18px] w-[18px]" aria-hidden /> : <Eye className="h-[18px] w-[18px]" aria-hidden />}
      </button>
    </div>
  );
}
