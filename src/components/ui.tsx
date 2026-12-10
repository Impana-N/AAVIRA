import { X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';

export function cx(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(' ');
}

/* ------------------------------------------------------------------ button */

type Variant = 'primary' | 'gold' | 'outline' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const variants: Record<Variant, string> = {
  primary: 'bg-sage text-ivory hover:bg-espresso border border-transparent',
  gold: 'bg-champagne text-espresso hover:bg-sand border border-champagne',
  outline: 'bg-transparent text-espresso border border-espresso/25 hover:border-espresso/60 hover:bg-cream',
  ghost: 'bg-transparent text-espresso border border-transparent hover:bg-sand/40',
  danger: 'bg-transparent text-[#8c2f24] border border-[#8c2f24]/35 hover:bg-[#8c2f24]/8',
};

const sizes: Record<Size, string> = {
  sm: 'px-3.5 py-2 text-[11px]',
  md: 'px-5 py-2.5 text-[11.5px]',
  lg: 'px-7 py-3.5 text-xs',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  full?: boolean;
  loading?: boolean;
  to?: string;
  href?: string;
}

export function Button({
  variant = 'primary',
  size = 'md',
  full,
  loading,
  to,
  href,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  const classes = cx(
    'inline-flex items-center justify-center gap-2 uppercase tracking-[0.18em] font-medium transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed',
    variants[variant],
    sizes[size],
    full && 'w-full',
    className,
  );

  if (to) {
    return (
      <Link to={to} className={classes}>
        {children}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={classes} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  }

  return (
    <button className={classes} disabled={disabled || loading} {...rest}>
      {loading ? <Spinner className="h-3.5 w-3.5" /> : null}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------- forms */

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs text-[#8c2f24]">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-taupe">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx('field-control', className)} {...rest} />;
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx('field-control resize-y', className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx('field-control cursor-pointer', className)} {...rest}>
      {children}
    </select>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-3">
      <span>
        <span className="block text-sm text-espresso">{label}</span>
        {description ? <span className="mt-0.5 block text-xs leading-relaxed text-taupe">{description}</span> : null}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="h-5 w-9 rounded-full bg-sand transition-colors duration-300 peer-checked:bg-sage" />
        <span className="pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-cream shadow-sm transition-transform duration-300 peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

/* -------------------------------------------------------------- surfaces */

export function Card({
  children,
  className,
  as: Tag = 'div',
}: {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'section' | 'article' | 'li';
}) {
  return <Tag className={cx('panel rounded-[2px]', className)}>{children}</Tag>;
}

type Tone = 'neutral' | 'sage' | 'gold' | 'muted' | 'danger';

const tones: Record<Tone, string> = {
  neutral: 'bg-cream text-espresso border-espresso/15',
  sage: 'bg-sage/10 text-sage border-sage/25',
  gold: 'bg-champagne/35 text-[#6f5540] border-champagne',
  muted: 'bg-ivory text-taupe border-taupe/25',
  danger: 'bg-[#8c2f24]/8 text-[#8c2f24] border-[#8c2f24]/25',
};

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 border px-2.5 py-1 text-[10px] uppercase tracking-[0.14em]',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Progress({ value, className, tone = 'sage' }: { value: number; className?: string; tone?: 'sage' | 'gold' }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={cx('h-[3px] w-full overflow-hidden bg-sand/80', className)}>
      <div
        className={cx('h-full transition-[width] duration-700 ease-out', tone === 'sage' ? 'bg-sage' : 'bg-taupe')}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cx('animate-spin', className ?? 'h-4 w-4')} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function LoadingBlock({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-10 text-sm text-taupe" role="status" aria-live="polite">
      <Spinner />
      <span>{label}…</span>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton rounded-[2px]', className ?? 'h-4 w-full')} />;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed border-taupe/30 bg-cream/50 px-6 py-14 text-center">
      {icon ? <div className="mb-4 text-taupe">{icon}</div> : null}
      <h3 className="font-serif text-2xl">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-taupe">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
}) {
  return (
    <div className={cx('max-w-2xl', align === 'center' && 'mx-auto text-center')}>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2 className="mt-3 font-serif text-3xl leading-tight sm:text-4xl md:text-[2.75rem]">{title}</h2>
      {description ? (
        <p className="mt-4 text-[0.9375rem] leading-relaxed text-taupe">{description}</p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ modal */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  size?: 'md' | 'lg';
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-espresso/45 px-4 py-10 backdrop-blur-[2px] sm:items-center">
      <div
        className={cx(
          'relative w-full bg-cream shadow-[var(--shadow-lift)]',
          size === 'lg' ? 'max-w-3xl' : 'max-w-lg',
        )}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-6 border-b border-taupe/20 px-6 py-5">
          <div>
            <h2 className="font-serif text-2xl leading-snug">{title}</h2>
            {description ? <p className="mt-1 text-xs leading-relaxed text-taupe">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 -mt-1 p-2 text-taupe transition-colors hover:text-espresso"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ toast */

interface Toast {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

const ToastContext = createContext<{ notify: (message: string, tone?: 'success' | 'error') => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message, tone }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4800);
  }, []);

  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-[60] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={cx(
              'pointer-events-auto border px-4 py-3 text-xs tracking-wide shadow-[var(--shadow-soft)]',
              toast.tone === 'success'
                ? 'border-sage/30 bg-sage text-ivory'
                : 'border-[#8c2f24]/40 bg-[#8c2f24] text-ivory',
            )}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
}

/* ------------------------------------------------------------------- misc */

export function Divider({ className }: { className?: string }) {
  return <div className={cx('hairline', className)} />;
}

export function Stat({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  className?: string;
}) {
  return (
    <div className={cx('border-l border-taupe/25 pl-4', className)}>
      <p className="text-[10px] uppercase tracking-[0.18em] text-taupe">{label}</p>
      <p className="mt-1.5 font-serif text-2xl leading-none text-espresso sm:text-3xl">{value}</p>
      {sub ? <p className="mt-1.5 text-xs text-taupe">{sub}</p> : null}
    </div>
  );
}
