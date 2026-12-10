import { Menu, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { cx } from './ui';

export function Logo({ tone = 'dark', className }: { tone?: 'dark' | 'light'; className?: string }) {
  return (
    <Link
      to="/"
      className={cx('group inline-flex items-baseline gap-2', className)}
      aria-label="AAVIRA home"
    >
      <span
        className={cx(
          'font-serif text-[1.65rem] leading-none tracking-[0.32em]',
          tone === 'dark' ? 'text-espresso' : 'text-ivory',
        )}
      >
        AAVIRA
      </span>
      <span
        className={cx(
          'hidden text-[9px] uppercase tracking-[0.3em] sm:inline',
          tone === 'dark' ? 'text-taupe' : 'text-champagne',
        )}
      >
        est. 2026
      </span>
    </Link>
  );
}

const navLinks = [
  { label: 'How it works', to: '/#how-it-works' },
  { label: 'Wishlists', to: '/#wishlists' },
  { label: 'For couples', to: '/#couples' },
  { label: 'Pricing', to: '/#pricing' },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header
      className={cx(
        'sticky top-0 z-40 border-b transition-all duration-500',
        scrolled
          ? 'border-taupe/20 bg-ivory/92 backdrop-blur-md'
          : 'border-transparent bg-transparent',
      )}
    >
      <div className="shell flex h-[70px] items-center justify-between gap-6">
        <Logo />

        <nav className="hidden items-center gap-8 lg:flex" aria-label="Primary">
          {navLinks.map((link) => (
            <a
              key={link.label}
              href={link.to}
              className="link-underline text-[11px] uppercase tracking-[0.18em] text-taupe transition-colors hover:text-espresso"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-5 md:flex">
          {user ? (
            <>
              <NavLink
                to={user.role === 'admin' ? '/admin' : '/dashboard'}
                className="text-[11px] uppercase tracking-[0.18em] text-espresso transition-opacity hover:opacity-70"
              >
                {user.role === 'admin' ? 'Admin' : 'Dashboard'}
              </NavLink>
              <Link
                to={user.role === 'admin' ? '/admin' : '/dashboard'}
                className="border border-espresso bg-espresso px-5 py-2.5 text-[11px] uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-sage"
              >
                Open AAVIRA
              </Link>
            </>
          ) : (
            <>
              <NavLink
                to="/login"
                className="link-underline text-[11px] uppercase tracking-[0.18em] text-espresso"
              >
                Sign in
              </NavLink>
              <Link
                to="/register"
                className="border border-espresso bg-espresso px-5 py-2.5 text-[11px] uppercase tracking-[0.18em] text-ivory transition-colors hover:bg-sage"
              >
                Create your page
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="p-2 text-espresso md:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open ? (
        <div className="border-t border-taupe/20 bg-ivory md:hidden">
          <div className="shell flex flex-col gap-1 py-4">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.to}
                onClick={() => setOpen(false)}
                className="py-2.5 text-[11px] uppercase tracking-[0.18em] text-taupe"
              >
                {link.label}
              </a>
            ))}
            <div className="mt-3 flex flex-col gap-2 border-t border-taupe/20 pt-4">
              {user ? (
                <Link
                  to={user.role === 'admin' ? '/admin' : '/dashboard'}
                  onClick={() => setOpen(false)}
                  className="border border-espresso bg-espresso px-5 py-3 text-center text-[11px] uppercase tracking-[0.18em] text-ivory"
                >
                  Open AAVIRA
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setOpen(false)}
                    className="border border-espresso/25 px-5 py-3 text-center text-[11px] uppercase tracking-[0.18em]"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setOpen(false)}
                    className="border border-espresso bg-espresso px-5 py-3 text-center text-[11px] uppercase tracking-[0.18em] text-ivory"
                  >
                    Create your page
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-taupe/25 bg-espresso text-ivory">
      <div className="shell grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <p className="font-serif text-2xl tracking-[0.3em]">AAVIRA</p>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-ivory/60">
            A considered way to give at Indian weddings. Wishlists, group gifting and celebration pages,
            built with care.
          </p>
          <p className="mt-6 text-[10px] uppercase tracking-[0.2em] text-champagne">
            Make every wish meaningful.
          </p>
        </div>

        <FooterColumn
          title="Product"
          links={[
            { label: 'How it works', to: '/#how-it-works' },
            { label: 'Wishlists', to: '/#wishlists' },
            { label: 'Group gifting', to: '/#group-gifting' },
            { label: 'Pricing', to: '/#pricing' },
          ]}
        />
        <FooterColumn
          title="Couples"
          links={[
            { label: 'Create a page', to: '/register' },
            { label: 'Sign in', to: '/login' },
            { label: 'Live example', to: '/wedding/ananya-and-arjun' },
            { label: 'Receipt lookup', to: '/receipt' },
          ]}
        />
        <FooterColumn
          title="Company"
          links={[
            { label: 'Frequently asked', to: '/#faq' },
            { label: 'Privacy', to: '/legal/privacy' },
            { label: 'Terms', to: '/legal/terms' },
            { label: 'Support', to: '/support' },
          ]}
        />
      </div>

      <div className="border-t border-ivory/12">
        <div className="shell flex flex-col gap-3 py-6 text-[10px] uppercase tracking-[0.18em] text-ivory/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} AAVIRA. Crafted in Bengaluru.</p>
          <p>Payments run in sandbox mode · No real money is collected</p>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: { label: string; to: string }[] }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.22em] text-champagne">{title}</p>
      <ul className="mt-4 space-y-2.5">
        {links.map((link) => (
          <li key={link.label}>
            <Link
              to={link.to}
              className="text-sm text-ivory/70 transition-colors hover:text-ivory"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Photo({
  src,
  alt,
  className,
  children,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  children?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const showFallback = !src || failed;

  return (
    <div className={cx('relative overflow-hidden bg-sand', className)}>
      {showFallback ? (
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(140deg, #E9DFD0 0%, #D9C6AE 42%, #C8A08E 72%, #967B68 100%)',
          }}
          aria-hidden="true"
        />
      ) : (
        <img
          src={src ?? undefined}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      {children}
    </div>
  );
}
