import {
  CheckCircle2,
  Gift,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  LoadingBlock,
  Modal,
  Progress,
  Select,
  TextArea,
  TextInput,
  cx,
  useToast,
} from '../../components/ui';
import { errorMessage, http } from '../../lib/api';
import { categoryLabel, inr, rupeesToPaise } from '../../lib/format';
import type { Totals, WishlistCategory, WishlistItem } from '../../lib/types';
import { useDashboard } from './DashboardLayout';

const CATEGORY_HINTS: Record<WishlistCategory, string> = {
  physical: 'Furniture, appliances, home essentials, personal gifts',
  experience: 'Honeymoon, travel, dining, adventures',
  goal: 'Home fund, savings, milestones you define',
};

interface Draft {
  id: string | null;
  title: string;
  description: string;
  category: WishlistCategory;
  imageUrl: string;
  target: string;
  minContribution: string;
  allowOverfunding: boolean;
  visibility: 'public' | 'unlisted' | 'private';
}

const emptyDraft: Draft = {
  id: null,
  title: '',
  description: '',
  category: 'physical',
  imageUrl: '',
  target: '',
  minContribution: '501',
  allowOverfunding: false,
  visibility: 'public',
};

export function WishlistPage() {
  const { wedding, applyTotals } = useDashboard();
  const { notify } = useToast();
  const [items, setItems] = useState<WishlistItem[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | WishlistCategory>('all');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    http
      .get<{ items: WishlistItem[] }>(`/api/weddings/${wedding.id}/wishlist`)
      .then((data) => live && setItems(data.items))
      .catch((issue) => {
        if (live) {
          setItems([]);
          setError(errorMessage(issue));
        }
      });
    return () => {
      live = false;
    };
  }, [wedding.id]);

  async function refresh() {
    const data = await http.get<{ items: WishlistItem[] }>(`/api/weddings/${wedding.id}/wishlist`);
    setItems(data.items);
    const raised = data.items.reduce((sum, item) => sum + item.contributed, 0);
    const goal = data.items.reduce((sum, item) => sum + item.targetAmount, 0);
    applyTotals((current: Totals): Totals => ({
      ...current,
      raised,
      goal,
      itemCount: data.items.length,
      fundedCount: data.items.filter((item) => item.isFunded).length,
      progress: goal > 0 ? Math.min(100, Math.round((raised / goal) * 100)) : 0,
    }));
  }

  function openCreate() {
    setError(null);
    setDraft({ ...emptyDraft });
  }

  function openEdit(item: WishlistItem) {
    setError(null);
    setDraft({
      id: item.id,
      title: item.title,
      description: item.description ?? '',
      category: item.category,
      imageUrl: item.imageUrl ?? '',
      target: String(Math.round(item.targetAmount / 100)),
      minContribution: String(Math.round(item.minContribution / 100)),
      allowOverfunding: item.allowOverfunding,
      visibility: item.visibility,
    });
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !draft) return;
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('weddingId', wedding.id);
      body.append('kind', 'wishlist');
      const data = await http.post<{ url: string }>('/api/uploads', body);
      setDraft((current) => (current ? { ...current, imageUrl: data.url } : current));
    } catch (issue) {
      setError(errorMessage(issue));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError(null);
    setSaving(true);
    const payload = {
      title: draft.title.trim(),
      description: draft.description.trim(),
      category: draft.category,
      imageUrl: draft.imageUrl.trim(),
      targetAmount: rupeesToPaise(draft.target),
      minContribution: rupeesToPaise(draft.minContribution || '1'),
      allowOverfunding: draft.allowOverfunding,
      visibility: draft.visibility,
    };
    try {
      if (draft.id) {
        const data = await http.patch<{ item: WishlistItem }>(
          `/api/weddings/${wedding.id}/wishlist/${draft.id}`,
          payload,
        );
        setItems((current) =>
          (current ?? []).map((item) => (item.id === data.item.id ? data.item : item)),
        );
        notify('Wish updated.');
      } else {
        const data = await http.post<{ item: WishlistItem }>(
          `/api/weddings/${wedding.id}/wishlist`,
          payload,
        );
        setItems((current) => [...(current ?? []), data.item]);
        notify('Wish added to your wishlist.');
      }
      setDraft(null);
      await refresh();
    } catch (issue) {
      setError(errorMessage(issue));
    } finally {
      setSaving(false);
    }
  }

  async function toggleFunded(item: WishlistItem) {
    try {
      await http.patch(`/api/weddings/${wedding.id}/wishlist/${item.id}`, {
        status: item.status === 'completed' ? 'active' : 'completed',
      });
      await refresh();
      notify(item.status === 'completed' ? 'Wish reopened.' : 'Marked as fulfilled.');
    } catch (issue) {
      notify(errorMessage(issue), 'error');
    }
  }

  async function remove(item: WishlistItem) {
    if (!window.confirm(`Delete “${item.title}”? Contributions stay in your records.`)) return;
    try {
      await http.delete(`/api/weddings/${wedding.id}/wishlist/${item.id}`);
      setItems((current) => (current ?? []).filter((entry) => entry.id !== item.id));
      await refresh();
      notify('Wish removed.');
    } catch (issue) {
      notify(errorMessage(issue), 'error');
    }
  }

  const visible = (items ?? []).filter((item) => filter === 'all' || item.category === filter);
  const grouped: Record<WishlistCategory, number> = { physical: 0, experience: 0, goal: 0 };
  (items ?? []).forEach((item) => {
    grouped[item.category] += 1;
  });

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Wishlist</p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl">Gifts, experiences & goals</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-taupe">
            Every wish can be funded by many guests together. Progress updates only after a payment is
            verified.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add wish
        </Button>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'physical', 'experience', 'goal'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={cx(
              'border px-3.5 py-1.5 text-[11px] uppercase tracking-[0.14em] transition-colors',
              filter === key
                ? 'border-sage bg-sage text-ivory'
                : 'border-taupe/30 text-taupe hover:border-taupe/60 hover:text-espresso',
            )}
          >
            {key === 'all' ? `All (${items?.length ?? 0})` : `${categoryLabel(key)} (${grouped[key]})`}
          </button>
        ))}
      </div>

      {error && !draft ? (
        <p role="alert" className="border border-[#8c2f24]/30 bg-[#8c2f24]/5 p-3 text-xs text-[#8c2f24]">
          {error}
        </p>
      ) : null}

      {!items ? (
        <LoadingBlock label="Loading your wishlist" />
      ) : visible.length === 0 ? (
        <div className="panel p-2">
          <EmptyState
            icon={<Gift className="h-6 w-6" strokeWidth={1.3} />}
            title={items.length === 0 ? 'Your wishlist is a blank page' : 'Nothing in this category yet'}
            description={
              items.length === 0
                ? 'Start with the gifts you truly want — a coffee table, a honeymoon night, or a first-home fund.'
                : 'Add a wish in this category, or switch filters to see the rest.'
            }
            action={
              <Button size="sm" onClick={openCreate}>
                Add a wish
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => (
            <article key={item.id} className="group panel overflow-hidden">
              <div className="relative aspect-[16/10] overflow-hidden bg-sand/50">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="grid h-full place-items-center">
                    <Gift className="h-7 w-7 text-taupe/50" strokeWidth={1.2} />
                  </div>
                )}
                <div className="absolute left-3 top-3 flex gap-1.5">
                  <Badge tone="gold">{categoryLabel(item.category)}</Badge>
                  {item.isFunded ? <Badge tone="sage">Funded</Badge> : null}
                  {item.visibility !== 'public' ? <Badge tone="muted">Hidden</Badge> : null}
                </div>
              </div>

              <div className="p-5">
                <h2 className="font-serif text-xl leading-snug">{item.title}</h2>
                {item.description ? (
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-taupe">
                    {item.description}
                  </p>
                ) : null}

                <div className="mt-4">
                  <Progress value={item.progress} tone={item.isFunded ? 'sage' : 'gold'} />
                  <div className="mt-2 flex items-baseline justify-between text-[11px] text-taupe">
                    <span>
                      {inr(item.contributed)} <span className="text-taupe/60">of {inr(item.targetAmount)}</span>
                    </span>
                    <span>{item.progress}%</span>
                  </div>
                </div>

                <p className="mt-2 text-[10px] uppercase tracking-[0.12em] text-taupe/80">
                  {item.contributorCount === 0
                    ? 'No contributions yet'
                    : `${item.contributorCount} ${item.contributorCount === 1 ? 'contributor' : 'contributors'}`}
                </p>

                <div className="mt-4 flex items-center justify-between border-t border-taupe/15 pt-3">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={`Edit ${item.title}`}
                      className="p-1.5 text-taupe transition-colors hover:text-espresso"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFunded(item)}
                      aria-label={item.status === 'completed' ? `Reopen ${item.title}` : `Mark ${item.title} fulfilled`}
                      className={cx(
                        'p-1.5 transition-colors',
                        item.status === 'completed'
                          ? 'text-sage hover:text-sage/70'
                          : 'text-taupe hover:text-sage',
                      )}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(item)}
                      aria-label={`Delete ${item.title}`}
                      className="p-1.5 text-taupe transition-colors hover:text-[#8c2f24]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <span className="text-[10px] uppercase tracking-[0.12em] text-taupe/70">
                    {item.status === 'completed' ? 'Fulfilled' : 'Active'}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit wish' : 'Add a wish'}
        description="Guests can contribute any amount above your minimum, and multiple people can fund one wish together."
        size="lg"
      >
        {draft ? (
          <form onSubmit={submit} className="space-y-4">
            <Field label="Title" htmlFor="wish-title">
              <TextInput
                id="wish-title"
                required
                value={draft.title}
                onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                placeholder="Handcrafted sheesham coffee table"
                maxLength={140}
              />
            </Field>

            <Field label="Description" htmlFor="wish-description">
              <TextArea
                id="wish-description"
                rows={3}
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                placeholder="Why this matters to you, or where it will live in your first home."
                maxLength={1200}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category" htmlFor="wish-category" hint={CATEGORY_HINTS[draft.category]}>
                <Select
                  id="wish-category"
                  value={draft.category}
                  onChange={(event) =>
                    setDraft({ ...draft, category: event.target.value as WishlistCategory })
                  }
                >
                  <option value="physical">Physical gift</option>
                  <option value="experience">Experience</option>
                  <option value="goal">Personal goal</option>
                </Select>
              </Field>
              <Field label="Visibility" htmlFor="wish-visibility">
                <Select
                  id="wish-visibility"
                  value={draft.visibility}
                  onChange={(event) =>
                    setDraft({ ...draft, visibility: event.target.value as Draft['visibility'] })
                  }
                >
                  <option value="public">Public</option>
                  <option value="unlisted">Link only</option>
                  <option value="private">Private</option>
                </Select>
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Target amount (₹)" htmlFor="wish-target">
                <TextInput
                  id="wish-target"
                  required
                  inputMode="numeric"
                  value={draft.target}
                  onChange={(event) => setDraft({ ...draft, target: event.target.value })}
                  placeholder="45000"
                />
              </Field>
              <Field label="Minimum contribution (₹)" htmlFor="wish-min">
                <TextInput
                  id="wish-min"
                  inputMode="numeric"
                  value={draft.minContribution}
                  onChange={(event) => setDraft({ ...draft, minContribution: event.target.value })}
                  placeholder="501"
                />
              </Field>
            </div>

            <label className="flex items-start gap-3 border border-taupe/20 p-3">
              <input
                type="checkbox"
                checked={draft.allowOverfunding}
                onChange={(event) => setDraft({ ...draft, allowOverfunding: event.target.checked })}
                className="mt-0.5 h-4 w-4 accent-sage"
              />
              <span>
                <span className="block text-sm text-espresso">Allow contributions beyond the target</span>
                <span className="block text-[11px] text-taupe">
                  Off by default — we cap the last contribution at the remaining amount.
                </span>
              </span>
            </label>

            <div className="border border-taupe/20 p-3">
              <div className="flex items-center gap-3">
                <div className="h-16 w-24 shrink-0 overflow-hidden bg-sand/50">
                  {draft.imageUrl ? (
                    <img src={draft.imageUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center">
                      <Sparkles className="h-4 w-4 text-taupe/50" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-taupe">Image</p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      onChange={(event) => void upload(event)}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                    >
                      {uploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" />
                      )}
                      {uploading ? 'Uploading' : 'Upload'}
                    </Button>
                    {draft.imageUrl ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setDraft({ ...draft, imageUrl: '' })}
                      >
                        Clear
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
              <TextInput
                className="mt-3"
                value={draft.imageUrl}
                onChange={(event) => setDraft({ ...draft, imageUrl: event.target.value })}
                placeholder="…or paste an image URL"
                aria-label="Image URL"
              />
            </div>

            {error ? (
              <p role="alert" className="text-xs text-[#8c2f24]">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 border-t border-taupe/15 pt-4">
              <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {draft.id ? 'Save changes' : 'Add to wishlist'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
