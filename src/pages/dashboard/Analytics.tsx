import { Eye, Heart, TrendingUp, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LoadingBlock, Progress, cx } from '../../components/ui';
import { errorMessage, http } from '../../lib/api';
import { categoryLabel, formatDay, inr, inrShort } from '../../lib/format';
import type { Analytics } from '../../lib/types';
import { useDashboard } from './DashboardLayout';

function Sparkbars({
  data,
  format,
  tone = 'sage',
}: {
  data: { label: string; value: number }[];
  format: (value: number) => string;
  tone?: 'sage' | 'gold';
}) {
  const max = Math.max(1, ...data.map((point) => point.value));
  return (
    <div className="flex h-40 items-end gap-1.5">
      {data.map((point) => (
        <div key={point.label} className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5">
          <span className="pointer-events-none text-[9px] text-taupe opacity-0 transition-opacity group-hover:opacity-100">
            {format(point.value)}
          </span>
          <div
            className={cx(
              'w-full transition-all duration-500',
              tone === 'sage' ? 'bg-sage/70 group-hover:bg-sage' : 'bg-champagne group-hover:bg-taupe/70',
            )}
            style={{ height: `${Math.max(2, (point.value / max) * 100)}%` }}
            title={`${point.label}: ${format(point.value)}`}
          />
          <span className="text-[9px] text-taupe/70">{point.label}</span>
        </div>
      ))}
    </div>
  );
}

export function AnalyticsPage() {
  const { wedding } = useDashboard();
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    http
      .get<{ analytics: Analytics }>(`/api/weddings/${wedding.id}/analytics`)
      .then((payload) => live && setData(payload.analytics))
      .catch((issue) => live && setError(errorMessage(issue)));
    return () => {
      live = false;
    };
  }, [wedding.id]);

  if (error) {
    return (
      <div className="panel p-8 text-center">
        <p className="font-serif text-2xl">Analytics unavailable</p>
        <p className="mt-2 text-sm text-taupe">{error}</p>
      </div>
    );
  }

  if (!data) return <LoadingBlock label="Crunching your numbers" />;

  const visits = data.visits.series.map((point) => ({ label: formatDay(point.date), value: point.views }));
  const gifts = data.contributions.series.map((point) => ({ label: formatDay(point.date), value: point.amount }));
  const maxCategory = Math.max(1, ...data.categories.map((entry) => entry.amount));

  const cards = [
    {
      label: 'Page visits',
      value: String(data.visits.total),
      sub: `${data.visits.unique} unique guests`,
      icon: Eye,
    },
    {
      label: 'Contribution value',
      value: inr(data.contributions.total),
      sub: `${data.contributions.count} verified gifts`,
      icon: TrendingUp,
    },
    {
      label: 'Contributors',
      value: String(data.contributions.contributors),
      sub: `${data.conversionRate}% of visitors gave`,
      icon: Users,
    },
    {
      label: 'Wishlist funded',
      value: `${data.wishlist.progress}%`,
      sub: `${data.wishlist.funded} of ${data.wishlist.items} wishes`,
      icon: Heart,
    },
  ];

  return (
    <div className="space-y-7">
      <header>
        <p className="eyebrow">Analytics</p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl">How your page is received</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-taupe">
          Visits are counted once per guest per day. Contributions only include payments verified by the
          gateway.
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="border border-taupe/20 bg-cream/50 p-5">
            <div className="flex items-start justify-between">
              <p className="text-[10px] uppercase tracking-[0.18em] text-taupe">{card.label}</p>
              <card.icon className="h-4 w-4 text-taupe/70" strokeWidth={1.5} />
            </div>
            <p className="mt-3 font-serif text-3xl leading-none">{card.value}</p>
            <p className="mt-2 text-[11px] text-taupe">{card.sub}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel p-6">
          <h2 className="font-serif text-xl">Visits · last 14 days</h2>
          <p className="mt-1 text-[11px] text-taupe">Total views of your wedding page</p>
          <div className="mt-5">
            <Sparkbars data={visits} format={(value) => `${value} views`} />
          </div>
        </section>

        <section className="panel p-6">
          <h2 className="font-serif text-xl">Contributions · last 14 days</h2>
          <p className="mt-1 text-[11px] text-taupe">Verified value received each day</p>
          <div className="mt-5">
            <Sparkbars data={gifts} format={(value) => inrShort(value)} tone="gold" />
          </div>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel p-6">
          <h2 className="font-serif text-xl">Where gifts go</h2>
          {data.categories.length === 0 ? (
            <p className="mt-3 text-sm text-taupe">No verified contributions yet.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {data.categories.map((entry) => (
                <li key={entry.category}>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-espresso">{categoryLabel(entry.category)}</span>
                    <span className="text-taupe">{inr(entry.amount)}</span>
                  </div>
                  <div className="mt-2">
                    <Progress value={Math.round((entry.amount / maxCategory) * 100)} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel p-6">
          <h2 className="font-serif text-xl">Most loved wishes</h2>
          {data.topItems.length === 0 ? (
            <p className="mt-3 text-sm text-taupe">Add wishes to see which ones guests gravitate to.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {data.topItems.slice(0, 5).map((item) => (
                <li key={item.id}>
                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="truncate text-espresso">{item.title}</span>
                    <span className="shrink-0 text-taupe">{item.progress}%</span>
                  </div>
                  <div className="mt-2">
                    <Progress value={item.progress} tone={item.progress >= 100 ? 'sage' : 'gold'} />
                  </div>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.1em] text-taupe/70">
                    {inr(item.contributed)} of {inr(item.targetAmount)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
