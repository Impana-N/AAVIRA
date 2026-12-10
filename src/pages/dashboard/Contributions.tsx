import { ArrowLeft, ArrowRight, ExternalLink, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, EmptyState, LoadingBlock, cx } from '../../components/ui';
import { errorMessage, http } from '../../lib/api';
import { inr, timeAgo } from '../../lib/format';
import type { Contribution, PageMeta } from '../../lib/types';
import { useDashboard } from './DashboardLayout';

const FILTERS = [
  { key: '', label: 'All' },
  { key: 'verified', label: 'Verified' },
  { key: 'pending', label: 'Pending' },
  { key: 'failed', label: 'Failed' },
  { key: 'refunded', label: 'Refunded' },
] as const;

const STATUS_TONE = {
  verified: 'sage',
  pending: 'gold',
  failed: 'danger',
  refunded: 'muted',
} as const;

export function ContributionsPage() {
  const { wedding, totals } = useDashboard();
  const [rows, setRows] = useState<Contribution[] | null>(null);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [status, setStatus] = useState<string>('');
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setRows(null);
    const params = new URLSearchParams({ page: String(page), limit: '12' });
    if (status) params.set('status', status);
    http
      .get<{ contributions: Contribution[]; meta: PageMeta }>(
        `/api/weddings/${wedding.id}/contributions?${params.toString()}`,
      )
      .then((data) => {
        if (!live) return;
        setRows(data.contributions);
        setMeta(data.meta);
        setError(null);
      })
      .catch((issue) => {
        if (!live) return;
        setRows([]);
        setError(errorMessage(issue));
      });
    return () => {
      live = false;
    };
  }, [wedding.id, status, page]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(
      (row) =>
        row.guestName.toLowerCase().includes(needle) ||
        row.guestEmail.toLowerCase().includes(needle) ||
        row.receiptCode.toLowerCase().includes(needle) ||
        (row.itemTitle ?? '').toLowerCase().includes(needle),
    );
  }, [rows, query]);

  return (
    <div className="space-y-7">
      <header>
        <p className="eyebrow">Contributions</p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl">Every gift, accounted for</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-taupe">
          Only payments verified by the gateway count towards your wishlist. Guest contact details stay
          private to you.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="border border-taupe/20 bg-cream/50 p-5">
          <p className="text-[10px] uppercase tracking-[0.18em] text-taupe">Verified total</p>
          <p className="mt-2 font-serif text-3xl">{inr(totals.raised)}</p>
        </div>
        <div className="border border-taupe/20 bg-cream/50 p-5">
          <p className="text-[10px] uppercase tracking-[0.18em] text-taupe">Contributors</p>
          <p className="mt-2 font-serif text-3xl">{totals.contributorCount}</p>
        </div>
        <div className="border border-taupe/20 bg-cream/50 p-5">
          <p className="text-[10px] uppercase tracking-[0.18em] text-taupe">Gifts received</p>
          <p className="mt-2 font-serif text-3xl">{totals.contributionCount}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={() => {
                setStatus(filter.key);
                setPage(1);
              }}
              className={cx(
                'border px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] transition-colors',
                status === filter.key
                  ? 'border-sage bg-sage text-ivory'
                  : 'border-taupe/30 text-taupe hover:border-taupe/60 hover:text-espresso',
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-taupe/70" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search this page"
            aria-label="Search contributions"
            className="w-56 border border-taupe/25 bg-cream/60 py-2 pl-9 pr-3 text-xs text-espresso placeholder:text-taupe/60 focus:border-sage focus:outline-none"
          />
        </label>
      </div>

      {error ? (
        <p role="alert" className="border border-[#8c2f24]/30 bg-[#8c2f24]/5 p-3 text-xs text-[#8c2f24]">
          {error}
        </p>
      ) : null}

      {!rows ? (
        <LoadingBlock label="Loading contributions" />
      ) : filtered.length === 0 ? (
        <div className="panel p-2">
          <EmptyState
            title={query ? 'No matches on this page' : 'No contributions yet'}
            description={
              query
                ? 'Try a different name, email or receipt code.'
                : 'Share your wedding link — the first gift will appear here the moment it is verified.'
            }
            action={
              query ? undefined : (
                <Button size="sm" to="/dashboard/wedding">
                  Get your share link
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto border border-taupe/20 md:block">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="bg-cream/70 text-left text-[10px] uppercase tracking-[0.16em] text-taupe">
                  <th className="px-4 py-3 font-normal">Guest</th>
                  <th className="px-4 py-3 font-normal">Wish</th>
                  <th className="px-4 py-3 font-normal">Amount</th>
                  <th className="px-4 py-3 font-normal">Status</th>
                  <th className="px-4 py-3 font-normal">Received</th>
                  <th className="px-4 py-3 font-normal">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id} className="border-t border-taupe/15 align-top">
                    <td className="px-4 py-3">
                      <p className="text-espresso">
                        {row.isAnonymous ? 'Anonymous guest' : row.guestName}
                      </p>
                      <p className="text-[11px] text-taupe">{row.guestEmail}</p>
                    </td>
                    <td className="max-w-[220px] px-4 py-3 text-xs text-taupe">
                      {row.itemTitle ?? 'General gift'}
                      {row.message ? (
                        <span className="mt-1 block italic text-taupe/80">“{row.message}”</span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-serif text-base">{inr(row.amount)}</td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONE[row.status]}>{row.status}</Badge>
                      {row.payment?.signatureVerified ? (
                        <p className="mt-1 text-[10px] uppercase tracking-[0.1em] text-taupe/70">
                          Signature verified
                        </p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-taupe">
                      {row.verifiedAt ? timeAgo(row.verifiedAt) : timeAgo(row.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <a
                        href={`/receipt/${row.receiptCode}`}
                        className="link-underline inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.12em] text-taupe hover:text-espresso"
                      >
                        {row.receiptCode} <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {filtered.map((row) => (
              <li key={row.id} className="border border-taupe/20 bg-cream/40 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-espresso">
                      {row.isAnonymous ? 'Anonymous guest' : row.guestName}
                    </p>
                    <p className="truncate text-[11px] text-taupe">{row.itemTitle ?? 'General gift'}</p>
                  </div>
                  <p className="shrink-0 font-serif text-lg">{inr(row.amount)}</p>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <Badge tone={STATUS_TONE[row.status]}>{row.status}</Badge>
                  <a href={`/receipt/${row.receiptCode}`} className="text-[11px] text-taupe underline">
                    Receipt
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {meta && meta.pages > 1 ? (
        <div className="flex items-center justify-between border-t border-taupe/15 pt-4">
          <p className="text-[11px] uppercase tracking-[0.12em] text-taupe">
            Page {meta.page} of {meta.pages} · {meta.total} contributions
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= meta.pages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
