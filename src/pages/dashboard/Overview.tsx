import {
  ArrowRight,
  ArrowUpRight,
  CalendarHeart,
  Eye,
  Gift,
  Heart,
  MessageSquareHeart,
  Sparkles,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, EmptyState, LoadingBlock, Progress, cx, useToast } from '../../components/ui';
import { errorMessage, http } from '../../lib/api';
import { categoryLabel, daysUntil, formatDate, inr, inrShort, timeAgo } from '../../lib/format';
import type { Analytics, Contribution, OverviewPayload } from '../../lib/types';
import { useDashboard } from './DashboardLayout';

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: typeof Gift;
}) {
  return (
    <div className="border border-taupe/20 bg-cream/50 p-5">
      <div className="flex items-start justify-between">
        <p className="text-[10px] uppercase tracking-[0.18em] text-taupe">{label}</p>
        <Icon className="h-4 w-4 text-taupe/70" strokeWidth={1.5} />
      </div>
      <p className="mt-3 font-serif text-3xl leading-none">{value}</p>
      {sub ? <p className="mt-2 text-[11px] text-taupe">{sub}</p> : null}
    </div>
  );
}

export function OverviewPage() {
  const { wedding, applyWedding, applyTotals } = useDashboard();
  const { notify } = useToast();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [overview, stats] = await Promise.all([
          http.get<OverviewPayload>(`/api/weddings/${wedding.id}/overview`),
          http.get<{ analytics: Analytics }>(`/api/weddings/${wedding.id}/analytics`),
        ]);
        if (!live) return;
        setData(overview);
        setAnalytics(stats.analytics);
        applyWedding(overview.wedding);
        applyTotals(overview.totals);
        setError(null);
      } catch (issue) {
        if (live) setError(errorMessage(issue));
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wedding.id]);

  if (error) {
    return (
      <div className="panel p-8 text-center">
        <p className="font-serif text-2xl">Overview unavailable</p>
        <p className="mt-2 text-sm text-taupe">{error}</p>
      </div>
    );
  }

  if (!data) return <LoadingBlock label="Gathering your wedding summary…" />;

  const countdown = daysUntil(data.wedding.weddingDate);
  const avgGift =
    data.totals.contributionCount > 0
      ? Math.round(data.totals.raised / data.totals.contributionCount)
      : 0;
  const topItems = [...data.wishlist]
    .filter((item) => item.visibility === 'public')
    .sort((a, b) => b.contributed - a.contributed)
    .slice(0, 4);

  async function copyShare() {
    try {
      await navigator.clipboard.writeText(data!.wedding.shareUrl);
      notify('Wedding link copied.');
    } catch {
      notify('Copy failed — please copy the URL manually.', 'error');
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Overview</p>
          <h1 className="mt-2 font-serif text-3xl leading-tight sm:text-4xl">
            {data.wedding.partnerOne} <span className="text-taupe">&</span> {data.wedding.partnerTwo}
          </h1>
          <p className="mt-2 text-sm text-taupe">
            {data.wedding.weddingDate ? formatDate(data.wedding.weddingDate) : 'Wedding date pending'}
            {data.wedding.venue ? ` · ${data.wedding.venue}` : ''}
            {data.wedding.city ? `, ${data.wedding.city}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void copyShare()}>
            Share link
          </Button>
          <Button size="sm" to="/dashboard/wishlist">
            <Gift className="h-3.5 w-3.5" /> Add a wish
          </Button>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total contributions"
          value={inr(data.totals.raised)}
          sub={`${data.totals.contributionCount} verified gifts`}
          icon={Sparkles}
        />
        <StatCard
          label="Contributors"
          value={String(data.totals.contributorCount)}
          sub={`Average ${inr(avgGift)}`}
          icon={Users}
        />
        <StatCard
          label="Wishlist completion"
          value={`${data.totals.progress}%`}
          sub={`${data.totals.fundedCount} of ${data.totals.itemCount} wishes funded`}
          icon={Gift}
        />
        <StatCard
          label="Page visits"
          value={String(analytics?.visits.unique ?? 0)}
          sub={`${analytics?.visits.total ?? 0} total views`}
          icon={Eye}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <section className="panel p-6 sm:p-7">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl">Goal progress</h2>
            <Badge tone="gold">{data.totals.progress}% funded</Badge>
          </div>
          <div className="mt-5">
            <Progress value={data.totals.progress} />
            <div className="mt-3 flex items-baseline justify-between text-xs text-taupe">
              <span>{inr(data.totals.raised)} of {inr(data.totals.goal)}</span>
              <span>{inr(Math.max(0, data.totals.goal - data.totals.raised))} to go</span>
            </div>
          </div>

          <div className="mt-7 space-y-4">
            {topItems.length === 0 ? (
              <EmptyState
                title="Your wishlist is empty"
                description="Add the gifts, experiences and goals you would love your guests to contribute towards."
                action={
                  <Button to="/dashboard/wishlist" size="sm">
                    Create your first wish
                  </Button>
                }
              />
            ) : (
              topItems.map((item) => (
                <div key={item.id} className="border-b border-taupe/15 pb-3 last:border-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate text-sm text-espresso">{item.title}</p>
                    <span className="shrink-0 text-[11px] uppercase tracking-[0.12em] text-taupe">
                      {item.progress}%
                    </span>
                  </div>
                  <div className="mt-2">
                    <Progress value={item.progress} tone={item.isFunded ? 'sage' : 'gold'} />
                  </div>
                  <p className="mt-1.5 text-[11px] text-taupe">
                    {categoryLabel(item.category)} · {inr(item.contributed)} of {inr(item.targetAmount)}
                    {item.contributorCount > 0 ? ` · ${item.contributorCount} contributors` : ''}
                  </p>
                </div>
              ))
            )}
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-taupe/15 pt-4">
            <Link
              to="/dashboard/wishlist"
              className="link-underline text-[11px] uppercase tracking-[0.14em] text-taupe hover:text-espresso"
            >
              Manage wishlist
            </Link>
            <Link
              to="/dashboard/analytics"
              className="link-underline inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] text-taupe hover:text-espresso"
            >
              Analytics <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </section>

        <section className="space-y-5">
          <div className="relative overflow-hidden border border-sage/25 bg-sage p-6 text-ivory">
            <CalendarHeart className="absolute -right-4 -top-4 h-24 w-24 text-ivory/10" strokeWidth={1} />
            <p className="text-[10px] uppercase tracking-[0.2em] text-champagne">
              {countdown === null
                ? 'Wedding date'
                : countdown > 0
                  ? 'Counting down'
                  : countdown === 0
                    ? 'Today'
                    : 'Celebrated'}
            </p>
            <p className="mt-3 font-serif text-5xl leading-none">
              {countdown === null ? '—' : Math.abs(countdown)}
            </p>
            <p className="mt-2 text-xs text-ivory/70">
              {countdown === null
                ? 'Add your date to start the countdown.'
                : countdown > 0
                  ? 'days until you say yes, again.'
                  : 'days since your celebration.'}
            </p>
            <Link
              to="/dashboard/wedding"
              className="mt-5 inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] text-champagne hover:text-ivory"
            >
              Edit wedding details <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="panel p-6">
            <h2 className="font-serif text-xl">Recent activity</h2>
            {data.recentContributions.length === 0 ? (
              <p className="mt-3 text-sm text-taupe">
                No contributions yet. Share your page to invite the first gift.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {data.recentContributions.map((entry: Contribution) => (
                  <li key={entry.id} className="flex items-start gap-3">
                    <span
                      className={cx(
                        'mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full',
                        entry.status === 'verified' ? 'bg-sage/12 text-sage' : 'bg-champagne/40 text-taupe',
                      )}
                    >
                      <Heart className="h-3.5 w-3.5" strokeWidth={1.6} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-espresso">
                        {entry.guestName} · <span className="text-taupe">{inrShort(entry.amount)}</span>
                      </p>
                      <p className="truncate text-[11px] text-taupe">
                        {entry.itemTitle ?? 'General gift'} · {timeAgo(entry.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Link
              to="/dashboard/contributions"
              className="link-underline mt-5 inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] text-taupe hover:text-espresso"
            >
              All contributions <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>

          {data.pendingMessages > 0 ? (
            <Link
              to="/dashboard/guestbook"
              className="flex items-start gap-3 border border-champagne bg-champagne/25 p-5 transition-colors hover:bg-champagne/35"
            >
              <MessageSquareHeart className="mt-0.5 h-4 w-4 text-taupe" strokeWidth={1.6} />
              <div>
                <p className="text-sm text-espresso">
                  {data.pendingMessages} guest {data.pendingMessages === 1 ? 'wish is' : 'wishes are'} waiting
                  for approval
                </p>
                <p className="mt-1 text-[11px] uppercase tracking-[0.12em] text-taupe">
                  Moderate guestbook
                </p>
              </div>
            </Link>
          ) : null}
        </section>
      </div>
    </div>
  );
}
