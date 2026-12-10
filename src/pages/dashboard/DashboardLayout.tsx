import {
  BarChart3,
  CalendarHeart,
  Gift,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareHeart,
  Settings as SettingsIcon,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useOutletContext } from 'react-router-dom';
import { Logo } from '../../components/SiteChrome';
import { Badge, Button, LoadingBlock, Progress, cx, useToast } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { errorMessage, http } from '../../lib/api';
import { daysUntil, formatDate, inr } from '../../lib/format';
import type { Totals, WeddingSummary } from '../../lib/types';

export interface DashContextValue {
  wedding: WeddingSummary;
  weddings: WeddingSummary[];
  totals: Totals;
  reload: () => Promise<void>;
  applyWedding: (patch: Partial<WeddingSummary>) => void;
  applyTotals: (patch: Partial<Totals>) => void;
}

export function useDashboard(): DashContextValue {
  return useOutletContext<DashContextValue>();
}

const NAV = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/wedding', label: 'My Wedding', icon: Heart },
  { to: '/dashboard/wishlist', label: 'Wishlist', icon: Gift },
  { to: '/dashboard/contributions', label: 'Contributions', icon: Sparkles },
  { to: '/dashboard/guestbook', label: 'Guestbook', icon: MessageSquareHeart },
  { to: '/dashboard/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/dashboard/settings', label: 'Settings', icon: SettingsIcon },
];

export function DashboardLayout() {
  const { user, logout } = useAuth();
  const { notify } = useToast();
  const location = useLocation();
  const [weddings, setWeddings] = useState<WeddingSummary[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await http.get<{ weddings: WeddingSummary[] }>('/api/weddings');
      setWeddings(data.weddings);
      setActiveId((current) => {
        if (current && data.weddings.some((entry) => entry.id === current)) return current;
        return data.weddings[0]?.id ?? null;
      });
      setError(null);
    } catch (issue) {
      setError(errorMessage(issue));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setDrawer(false);
  }, [location.pathname]);

  const wedding = useMemo(
    () => weddings?.find((entry) => entry.id === activeId) ?? weddings?.[0] ?? null,
    [weddings, activeId],
  );

  const applyWedding = useCallback((patch: Partial<WeddingSummary>) => {
    setWeddings((current) =>
      current ? current.map((entry) => (entry.id === patch.id ? { ...entry, ...patch } : entry)) : current,
    );
  }, []);

  const applyTotals = useCallback((patch: Partial<Totals>) => {
    setWeddings((current) =>
      current
        ? current.map((entry) =>
            entry.id === activeId ? { ...entry, totals: { ...entry.totals, ...patch } } : entry,
          )
        : current,
    );
  }, [activeId]);

  async function copyShare() {
    if (!wedding) return;
    try {
      await navigator.clipboard.writeText(wedding.shareUrl);
      setCopied(true);
      notify('Wedding link copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      notify('Copy failed — select the link manually.', 'error');
    }
  }

  if (error) {
    return (
      <div className="shell py-24 text-center">
        <p className="font-serif text-3xl">We could not load your dashboard</p>
        <p className="mt-3 text-sm text-taupe">{error}</p>
        <Button className="mt-6" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  if (!weddings) return <LoadingBlock label="Opening your atelier…" />;

  if (!wedding) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory px-6">
        <div className="panel max-w-lg p-10 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-taupe" />
          <h1 className="mt-5 font-serif text-3xl">No wedding page yet</h1>
          <p className="mt-3 text-sm leading-relaxed text-taupe">
            Create your wedding profile to publish a shareable page, curate a wishlist and start
            receiving contributions.
          </p>
          <Button className="mt-7" onClick={() => (window.location.href = '/dashboard/wedding')}>
            Set up my wedding
          </Button>
        </div>
      </div>
    );
  }

  const countdown = daysUntil(wedding.weddingDate);

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-6 pt-7 pb-6">
        <Logo />
      </div>

      <div className="mx-4 border border-taupe/20 bg-cream/60 p-4">
        <p className="font-serif text-xl leading-tight">
          {wedding.partnerOne}
          <span className="text-taupe"> & </span>
          {wedding.partnerTwo}
        </p>
        <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-taupe">
          {wedding.weddingDate ? formatDate(wedding.weddingDate) : 'Date to be announced'}
        </p>
        <div className="mt-3">
          <Progress value={wedding.totals.progress} />
          <p className="mt-2 flex items-baseline justify-between text-[11px] text-taupe">
            <span>{inr(wedding.totals.raised)} raised</span>
            <span>{wedding.totals.progress}%</span>
          </p>
        </div>
      </div>

      <nav className="mt-5 flex-1 space-y-0.5 px-3">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cx(
                'group flex items-center gap-3 px-3 py-2.5 text-sm transition-colors',
                isActive
                  ? 'bg-sage text-ivory'
                  : 'text-espresso/75 hover:bg-sand/60 hover:text-espresso',
              )
            }
          >
            <item.icon className="h-4 w-4" strokeWidth={1.5} />
            <span className="tracking-wide">{item.label}</span>
          </NavLink>
        ))}
        {user?.role === 'admin' ? (
          <Link
            to="/admin"
            className="mt-1 flex items-center gap-3 border border-dashed border-taupe/30 px-3 py-2.5 text-sm text-taupe hover:border-taupe/60 hover:text-espresso"
          >
            <BarChart3 className="h-4 w-4" strokeWidth={1.5} />
            Admin console
          </Link>
        ) : null}
      </nav>

      <div className="space-y-3 border-t border-taupe/20 p-4">
        <button
          type="button"
          onClick={() => void copyShare()}
          className="flex w-full items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-taupe hover:text-espresso"
        >
          <Share2 className="h-3.5 w-3.5" />
          {copied ? 'Link copied' : 'Copy wedding link'}
        </button>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs text-espresso">{user?.fullName}</p>
            <p className="truncate text-[10px] uppercase tracking-[0.12em] text-taupe">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Sign out"
            className="p-1.5 text-taupe hover:text-espresso"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-ivory">
      <div className="mx-auto flex w-full max-w-[1500px]">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-taupe/20 bg-cream/40 lg:block">
          {sidebar}
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-taupe/20 bg-ivory/95 px-4 py-3 backdrop-blur lg:hidden">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open dashboard menu"
              className="p-2 text-espresso"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-serif text-lg">AAVIRA</span>
            <Button to={`/wedding/${wedding.slug}`} size="sm" variant="ghost">
              View page
            </Button>
          </header>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-taupe/20 bg-cream/50 px-4 py-3 sm:px-8">
            <div className="flex items-center gap-3">
              <Badge tone="sage">
                <CalendarHeart className="h-3 w-3" />
                {countdown === null
                  ? 'Date pending'
                  : countdown > 0
                    ? `${countdown} days to go`
                    : countdown === 0
                      ? 'Today is the day'
                      : 'Married'}
              </Badge>
              <span className="hidden text-[11px] uppercase tracking-[0.14em] text-taupe sm:inline">
                {wedding.visibility === 'public'
                  ? 'Public page'
                  : wedding.visibility === 'unlisted'
                    ? 'Unlisted — link only'
                    : 'Private'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button to={`/wedding/${wedding.slug}`} size="sm" variant="outline">
                View public page
              </Button>
              <Button to="/dashboard/wishlist" size="sm">
                Add a wish
              </Button>
            </div>
          </div>

          <main className="px-4 py-7 sm:px-8 sm:py-10">
            <Outlet
              context={{
                wedding,
                weddings,
                totals: wedding.totals,
                reload: load,
                applyWedding,
                applyTotals,
              } satisfies DashContextValue}
            />
          </main>
        </div>
      </div>

      {drawer ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-espresso/40"
            onClick={() => setDrawer(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-cream">
            <button
              type="button"
              onClick={() => setDrawer(false)}
              aria-label="Close menu"
              className="absolute right-3 top-3 p-2 text-taupe"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebar}
          </div>
        </div>
      ) : null}
    </div>
  );
}
