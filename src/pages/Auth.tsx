import { ArrowLeft, ArrowRight, Check, Mail } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/SiteChrome';
import { Button, Field, TextInput, useToast } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { errorMessage, http } from '../lib/api';

const AUTH_IMAGE =
  'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=1200&q=80';

function AuthShell({
  children,
  eyebrow,
  title,
  subtitle,
}: {
  children: ReactNode;
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="grid min-h-screen bg-ivory lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12 lg:px-16">
        <Logo />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="mt-3 font-serif text-4xl leading-tight">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-taupe">{subtitle}</p>
          <div className="mt-9">{children}</div>
        </div>
        <p className="text-[10px] uppercase tracking-[0.18em] text-taupe">
          © {new Date().getFullYear()} AAVIRA · Sandbox payments only
        </p>
      </div>

      <div className="relative hidden lg:block">
        <img
          src={AUTH_IMAGE}
          alt="Wedding rings resting on a soft linen cloth"
          className="absolute inset-0 h-full w-full object-cover"
          onError={(event) => {
            (event.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-espresso/85 via-espresso/25 to-espresso/10" />
        <div className="relative flex h-full flex-col justify-end p-12 text-ivory">
          <p className="font-serif text-3xl leading-snug">
            “The wishlist felt like a letter to our future selves — and everyone we love signed it.”
          </p>
          <p className="mt-5 text-[10px] uppercase tracking-[0.22em] text-champagne">
            Ananya & Arjun · Udaipur
          </p>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { notify } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const from = (location.state as { from?: string } | null)?.from;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const user = await login(email.trim(), password);
      notify(`Welcome back, ${user.fullName.split(' ')[0]}.`);
      navigate(from ?? (user.role === 'admin' ? '/admin' : '/dashboard'), { replace: true });
    } catch (issue) {
      setError(errorMessage(issue));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to AAVIRA"
      subtitle="Your wedding page, wishlist and guestbook, exactly as you left them."
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Email address" htmlFor="email">
          <TextInput
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="Password" htmlFor="password">
          <TextInput
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
          />
        </Field>

        {error ? (
          <p role="alert" className="border border-[#8c2f24]/25 bg-[#8c2f24]/8 px-4 py-3 text-xs text-[#8c2f24]">
            {error}
          </p>
        ) : null}

        <Button type="submit" full loading={busy}>
          Sign in
          {!busy ? <ArrowRight className="h-3.5 w-3.5" /> : null}
        </Button>

        <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-taupe">
          <Link to="/forgot-password" className="link-underline hover:text-espresso">
            Forgot password
          </Link>
          <Link to="/register" className="link-underline hover:text-espresso">
            Create an account
          </Link>
        </div>
      </form>

      <div className="mt-8 border border-taupe/25 bg-cream/70 p-4">
        <p className="text-[10px] uppercase tracking-[0.18em] text-taupe">Demo access</p>
        <p className="mt-2 text-xs leading-relaxed text-espresso">
          Couple · ananya@aavira.example / AaviraDemo!2026
          <br />
          Admin · admin@aavira.example / AaviraAdmin!2026
        </p>
      </div>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    partnerName: '',
    weddingDate: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        partnerName: form.partnerName.trim() || undefined,
        weddingDate: form.weddingDate || null,
      });
      notify(`Your wedding page is ready, ${result.user.fullName.split(' ')[0]}.`);
      navigate('/dashboard', { replace: true });
    } catch (issue) {
      setError(errorMessage(issue));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Begin"
      title="Create your wedding page"
      subtitle="Two minutes now, a lifetime of well-chosen gifts later. You can edit every detail afterwards."
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Your name" htmlFor="fullName">
          <TextInput
            id="fullName"
            required
            autoComplete="name"
            value={form.fullName}
            onChange={(event) => update('fullName', event.target.value)}
            placeholder="Ananya Sharma"
          />
        </Field>
        <Field label="Partner’s name" htmlFor="partnerName" hint="Optional — you can add this later.">
          <TextInput
            id="partnerName"
            value={form.partnerName}
            onChange={(event) => update('partnerName', event.target.value)}
            placeholder="Arjun Mehta"
          />
        </Field>
        <Field label="Email address" htmlFor="email">
          <TextInput
            id="email"
            type="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters.">
          <TextInput
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={form.password}
            onChange={(event) => update('password', event.target.value)}
            placeholder="••••••••"
          />
        </Field>
        <Field label="Wedding date" htmlFor="weddingDate" hint="Optional — helps your countdown.">
          <TextInput
            id="weddingDate"
            type="date"
            value={form.weddingDate}
            onChange={(event) => update('weddingDate', event.target.value)}
          />
        </Field>

        {error ? (
          <p role="alert" className="border border-[#8c2f24]/25 bg-[#8c2f24]/8 px-4 py-3 text-xs text-[#8c2f24]">
            {error}
          </p>
        ) : null}

        <Button type="submit" full loading={busy}>
          Create my page
          {!busy ? <ArrowRight className="h-3.5 w-3.5" /> : null}
        </Button>

        <p className="text-center text-[11px] uppercase tracking-[0.14em] text-taupe">
          Already with us?{' '}
          <Link to="/login" className="link-underline text-espresso">
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<{ resetUrl?: string | null; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const data = await http.post<{ sent: boolean; resetUrl?: string | null; message: string }>(
        '/api/auth/password-reset/request',
        { email: email.trim() },
      );
      setSent({ resetUrl: data.resetUrl ?? null, message: data.message });
    } catch (issue) {
      setError(errorMessage(issue));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Reset your password"
      subtitle="Enter the email you signed up with and we will send you a secure, single-use link."
    >
      {sent ? (
        <div className="space-y-5">
          <div className="border border-sage/25 bg-sage/8 p-5">
            <p className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-sage">
              <Check className="h-3.5 w-3.5" /> Request received
            </p>
            <p className="mt-2 text-sm leading-relaxed text-espresso">{sent.message}</p>
          </div>
          {sent.resetUrl ? (
            <div className="border border-taupe/25 bg-cream p-4">
              <p className="text-[10px] uppercase tracking-[0.18em] text-taupe">
                Email delivery is not configured in this environment
              </p>
              <Link
                to={sent.resetUrl.replace(/^https?:\/\/[^/]+/, '')}
                className="mt-2 block break-all text-xs text-sage underline decoration-champagne underline-offset-4"
              >
                {sent.resetUrl}
              </Link>
            </div>
          ) : null}
          <Button to="/login" variant="outline" full>
            Back to sign in
          </Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          <Field label="Email address" htmlFor="reset-email">
            <TextInput
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
          </Field>
          {error ? (
            <p role="alert" className="border border-[#8c2f24]/25 bg-[#8c2f24]/8 px-4 py-3 text-xs text-[#8c2f24]">
              {error}
            </p>
          ) : null}
          <Button type="submit" full loading={busy}>
            <Mail className="h-3.5 w-3.5" /> Send reset link
          </Button>
          <p className="text-center text-[11px] uppercase tracking-[0.14em] text-taupe">
            <Link to="/login" className="link-underline text-espresso">
              <ArrowLeft className="mr-1 inline h-3 w-3" /> Back to sign in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useToast();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      setError('Those passwords do not match.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await http.post('/api/auth/password-reset/confirm', { token, password });
      notify('Password updated. Please sign in.');
      navigate('/login', { replace: true });
    } catch (issue) {
      setError(errorMessage(issue));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Choose a new password"
      subtitle="Reset links expire quickly and can only be used once."
    >
      {token ? (
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          <Field label="New password" htmlFor="new-password" hint="At least 8 characters.">
            <TextInput
              id="new-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm-password">
            <TextInput
              id="confirm-password"
              type="password"
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </Field>
          {error ? (
            <p role="alert" className="border border-[#8c2f24]/25 bg-[#8c2f24]/8 px-4 py-3 text-xs text-[#8c2f24]">
              {error}
            </p>
          ) : null}
          <Button type="submit" full loading={busy}>
            Update password
          </Button>
        </form>
      ) : (
        <div className="space-y-5">
          <p className="border border-[#8c2f24]/25 bg-[#8c2f24]/8 px-4 py-3 text-xs text-[#8c2f24]">
            This reset link is missing its token. Request a new link to continue.
          </p>
          <Button to="/forgot-password" variant="outline" full>
            Request a new link
          </Button>
        </div>
      )}
    </AuthShell>
  );
}
