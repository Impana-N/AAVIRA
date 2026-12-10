import { Check, MessageSquareHeart, RotateCcw, ShieldAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, Button, EmptyState, LoadingBlock, cx, useToast } from '../../components/ui';
import { errorMessage, http } from '../../lib/api';
import { timeAgo } from '../../lib/format';
import type { GuestMessage, MessageStatus } from '../../lib/types';
import { useDashboard } from './DashboardLayout';

const TONE: Record<MessageStatus, 'sage' | 'gold' | 'danger'> = {
  approved: 'sage',
  pending: 'gold',
  rejected: 'danger',
};

export function GuestbookPage() {
  const { wedding } = useDashboard();
  const { notify } = useToast();
  const [messages, setMessages] = useState<GuestMessage[] | null>(null);
  const [filter, setFilter] = useState<'all' | MessageStatus>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    http
      .get<{ messages: GuestMessage[] }>(`/api/weddings/${wedding.id}/messages`)
      .then((data) => live && setMessages(data.messages))
      .catch((issue) => {
        if (!live) return;
        setMessages([]);
        setError(errorMessage(issue));
      });
    return () => {
      live = false;
    };
  }, [wedding.id]);

  async function moderate(message: GuestMessage, status: MessageStatus) {
    setBusy(message.id);
    try {
      await http.patch(`/api/weddings/${wedding.id}/messages/${message.id}`, { status });
      setMessages((current) =>
        (current ?? []).map((entry) =>
          entry.id === message.id ? { ...entry, status, moderatedAt: new Date().toISOString() } : entry,
        ),
      );
      notify(
        status === 'approved'
          ? 'Message published to your guestbook.'
          : status === 'rejected'
            ? 'Message hidden from guests.'
            : 'Message returned to review.',
      );
    } catch (issue) {
      notify(errorMessage(issue), 'error');
    } finally {
      setBusy(null);
    }
  }

  const counts = {
    all: messages?.length ?? 0,
    pending: (messages ?? []).filter((entry) => entry.status === 'pending').length,
    approved: (messages ?? []).filter((entry) => entry.status === 'approved').length,
    rejected: (messages ?? []).filter((entry) => entry.status === 'rejected').length,
  };

  const visible = (messages ?? []).filter((entry) => filter === 'all' || entry.status === filter);

  return (
    <div className="space-y-7">
      <header>
        <p className="eyebrow">Guestbook</p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl">Wishes from your people</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-taupe">
          Every message waits for your approval before it appears publicly. Approve what you love, hide the
          rest — nothing is deleted.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-1.5">
        {(['all', 'pending', 'approved', 'rejected'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={cx(
              'border px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] transition-colors',
              filter === key
                ? 'border-sage bg-sage text-ivory'
                : 'border-taupe/30 text-taupe hover:border-taupe/60 hover:text-espresso',
            )}
          >
            {key} ({counts[key]})
          </button>
        ))}
      </div>

      {error ? (
        <p role="alert" className="border border-[#8c2f24]/30 bg-[#8c2f24]/5 p-3 text-xs text-[#8c2f24]">
          {error}
        </p>
      ) : null}

      {!messages ? (
        <LoadingBlock label="Loading guestbook" />
      ) : visible.length === 0 ? (
        <div className="panel p-2">
          <EmptyState
            icon={<MessageSquareHeart className="h-6 w-6" strokeWidth={1.3} />}
            title={filter === 'all' ? 'No messages yet' : `No ${filter} messages`}
            description={
              filter === 'all'
                ? 'Guests can leave a wish with their contribution, or write directly on your wedding page.'
                : 'Switch filters to see the rest of your guestbook.'
            }
          />
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {visible.map((message) => (
            <li
              key={message.id}
              className={cx(
                'flex flex-col justify-between border bg-cream/40 p-5',
                message.status === 'pending' ? 'border-champagne' : 'border-taupe/20',
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <p className="font-serif text-lg">
                    {message.isAnonymous ? 'A well-wisher' : message.guestName}
                  </p>
                  <Badge tone={TONE[message.status]}>{message.status}</Badge>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-espresso/90">“{message.message}”</p>
                <p className="mt-3 text-[10px] uppercase tracking-[0.14em] text-taupe">
                  {timeAgo(message.createdAt)}
                  {message.moderatedAt ? ` · reviewed ${timeAgo(message.moderatedAt)}` : ''}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-taupe/15 pt-3">
                {message.status !== 'approved' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    loading={busy === message.id}
                    onClick={() => void moderate(message, 'approved')}
                  >
                    <Check className="h-3.5 w-3.5" /> Approve
                  </Button>
                ) : null}
                {message.status !== 'rejected' ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void moderate(message, 'rejected')}
                    disabled={busy === message.id}
                  >
                    <X className="h-3.5 w-3.5" /> Hide
                  </Button>
                ) : null}
                {message.status !== 'pending' ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void moderate(message, 'pending')}
                    disabled={busy === message.id}
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Re-review
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="flex items-start gap-2 border border-taupe/20 bg-sand/30 p-4 text-[11px] leading-relaxed text-taupe">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
        Guests can report a message from your public page. Reported messages are flagged for platform
        review and appear in the administrator dashboard.
      </p>
    </div>
  );
}
