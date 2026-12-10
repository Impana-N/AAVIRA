import { CalendarPlus, Check, Copy, ImagePlus, Loader2, MapPin, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Field,
  LoadingBlock,
  Select,
  TextArea,
  TextInput,
  Toggle,
  cx,
  useToast,
} from '../../components/ui';
import { errorMessage, http } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { Wedding, WeddingEvent } from '../../lib/types';
import { useDashboard } from './DashboardLayout';

interface FormState {
  partnerOne: string;
  partnerTwo: string;
  weddingDate: string;
  venue: string;
  city: string;
  country: string;
  story: string;
  description: string;
  coverImageUrl: string;
  theme: string;
  visibility: 'public' | 'unlisted' | 'private';
  allowAnonymous: boolean;
  showContributorNames: boolean;
  showGuestbook: boolean;
  showGoalAmounts: boolean;
  thankYouNote: string;
}

function toForm(wedding: Wedding): FormState {
  return {
    partnerOne: wedding.partnerOne,
    partnerTwo: wedding.partnerTwo,
    weddingDate: wedding.weddingDate ?? '',
    venue: wedding.venue ?? '',
    city: wedding.city ?? '',
    country: wedding.country ?? '',
    story: wedding.story ?? '',
    description: wedding.description ?? '',
    coverImageUrl: wedding.coverImageUrl ?? '',
    theme: wedding.theme,
    visibility: wedding.visibility,
    allowAnonymous: wedding.allowAnonymous,
    showContributorNames: wedding.showContributorNames,
    showGuestbook: wedding.showGuestbook,
    showGoalAmounts: wedding.showGoalAmounts,
    thankYouNote: wedding.thankYouNote ?? '',
  };
}

export function MyWeddingPage() {
  const { wedding, applyWedding, applyTotals } = useDashboard();
  const { notify } = useToast();
  const [form, setForm] = useState<FormState>(() => toForm(wedding));
  const [events, setEvents] = useState<WeddingEvent[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [eventDraft, setEventDraft] = useState({
    title: '',
    eventDate: '',
    startTime: '',
    venue: '',
    dressCode: '',
  });

  useEffect(() => {
    setForm(toForm(wedding));
  }, [wedding]);

  useEffect(() => {
    let live = true;
    http
      .get<{ events: WeddingEvent[] }>(`/api/weddings/${wedding.id}/events`)
      .then((data) => live && setEvents(data.events))
      .catch(() => live && setEvents([]));
    return () => {
      live = false;
    };
  }, [wedding.id]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        partnerOne: form.partnerOne.trim(),
        partnerTwo: form.partnerTwo.trim(),
        weddingDate: form.weddingDate || null,
        venue: form.venue.trim(),
        city: form.city.trim(),
        country: form.country.trim(),
        story: form.story.trim(),
        description: form.description.trim(),
        coverImageUrl: form.coverImageUrl.trim(),
        theme: form.theme,
        visibility: form.visibility,
        allowAnonymous: form.allowAnonymous,
        showContributorNames: form.showContributorNames,
        showGuestbook: form.showGuestbook,
        showGoalAmounts: form.showGoalAmounts,
        thankYouNote: form.thankYouNote.trim(),
      };
      const data = await http.patch<{ wedding: Wedding; totals: typeof wedding.totals }>(
        `/api/weddings/${wedding.id}`,
        payload,
      );
      applyWedding({ ...data.wedding, totals: data.totals });
      applyTotals(data.totals);
      notify('Wedding details saved.');
    } catch (issue) {
      setError(errorMessage(issue));
    } finally {
      setSaving(false);
    }
  }

  async function uploadCover(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('weddingId', wedding.id);
      body.append('kind', 'cover');
      const data = await http.post<{ url: string }>('/api/uploads', body);
      update('coverImageUrl', data.url);
      notify('Cover image uploaded — remember to save.');
    } catch (issue) {
      setError(errorMessage(issue));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function addEvent(event: FormEvent) {
    event.preventDefault();
    if (!eventDraft.title.trim()) return;
    try {
      const data = await http.post<{ event: WeddingEvent }>(`/api/weddings/${wedding.id}/events`, {
        title: eventDraft.title.trim(),
        eventDate: eventDraft.eventDate || null,
        startTime: eventDraft.startTime.trim(),
        venue: eventDraft.venue.trim(),
        dressCode: eventDraft.dressCode.trim(),
      });
      setEvents((current) => [...(current ?? []), data.event]);
      setEventDraft({ title: '', eventDate: '', startTime: '', venue: '', dressCode: '' });
      notify('Event added to your wedding schedule.');
    } catch (issue) {
      notify(errorMessage(issue), 'error');
    }
  }

  async function removeEvent(id: string) {
    try {
      await http.delete(`/api/weddings/${wedding.id}/events/${id}`);
      setEvents((current) => (current ?? []).filter((entry) => entry.id !== id));
      notify('Event removed.');
    } catch (issue) {
      notify(errorMessage(issue), 'error');
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(wedding.shareUrl);
      setCopied(true);
      notify('Wedding link copied.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Copy failed — please copy the URL manually.', 'error');
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="eyebrow">My Wedding</p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl">Your wedding page</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-taupe">
          This is the story your guests see. Edit the details, choose what stays private, and share a
          single beautiful link.
        </p>
      </header>

      <section className="panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.18em] text-taupe">Shareable link</p>
          <p className="mt-1 truncate text-sm text-espresso">{wedding.shareUrl}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void copyLink()}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy link'}
          </Button>
          <Button size="sm" to={`/wedding/${wedding.slug}`}>
            Preview
          </Button>
        </div>
      </section>

      <form onSubmit={save} className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="panel space-y-5 p-6">
            <h2 className="font-serif text-xl">The couple</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Partner one" htmlFor="partnerOne">
                <TextInput
                  id="partnerOne"
                  required
                  value={form.partnerOne}
                  onChange={(event) => update('partnerOne', event.target.value)}
                />
              </Field>
              <Field label="Partner two" htmlFor="partnerTwo">
                <TextInput
                  id="partnerTwo"
                  required
                  value={form.partnerTwo}
                  onChange={(event) => update('partnerTwo', event.target.value)}
                />
              </Field>
            </div>

            <Field label="Wedding date" htmlFor="weddingDate">
              <TextInput
                id="weddingDate"
                type="date"
                value={form.weddingDate}
                onChange={(event) => update('weddingDate', event.target.value)}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Venue" htmlFor="venue">
                <TextInput
                  id="venue"
                  value={form.venue}
                  onChange={(event) => update('venue', event.target.value)}
                  placeholder="City Palace"
                />
              </Field>
              <Field label="City" htmlFor="city">
                <TextInput
                  id="city"
                  value={form.city}
                  onChange={(event) => update('city', event.target.value)}
                  placeholder="Udaipur"
                />
              </Field>
            </div>

            <Field label="Short description" htmlFor="description" hint="One line shown under your names.">
              <TextInput
                id="description"
                value={form.description}
                onChange={(event) => update('description', event.target.value)}
                placeholder="A weekend of marigolds, lake light and everyone we love."
                maxLength={600}
              />
            </Field>

            <Field label="Your story" htmlFor="story" hint="Tell guests how you met, or what this day means.">
              <TextArea
                id="story"
                rows={6}
                value={form.story}
                onChange={(event) => update('story', event.target.value)}
                placeholder="We met over a spilled filter coffee in Bengaluru…"
                maxLength={4000}
              />
            </Field>

            <Field
              label="Thank-you note"
              htmlFor="thankYouNote"
              hint="Shown on the contribution confirmation screen."
            >
              <TextArea
                id="thankYouNote"
                rows={3}
                value={form.thankYouNote}
                onChange={(event) => update('thankYouNote', event.target.value)}
                maxLength={600}
              />
            </Field>
          </section>

          <section className="panel space-y-5 p-6">
            <h2 className="font-serif text-xl">Privacy & presentation</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Page visibility" htmlFor="visibility">
                <Select
                  id="visibility"
                  value={form.visibility}
                  onChange={(event) => update('visibility', event.target.value as FormState['visibility'])}
                >
                  <option value="public">Public — anyone with the link or search</option>
                  <option value="unlisted">Unlisted — only people with the link</option>
                  <option value="private">Private — you only</option>
                </Select>
              </Field>
              <Field label="Theme" htmlFor="theme">
                <Select
                  id="theme"
                  value={form.theme}
                  onChange={(event) => update('theme', event.target.value)}
                >
                  <option value="ivory">Ivory</option>
                  <option value="sage">Muted sage</option>
                  <option value="champagne">Champagne</option>
                  <option value="espresso">Espresso</option>
                </Select>
              </Field>
            </div>

            <div className="space-y-3 border-t border-taupe/15 pt-4">
              <Toggle
                checked={form.allowAnonymous}
                onChange={(value) => update('allowAnonymous', value)}
                label="Allow anonymous contributions"
                hint="Guests may contribute without displaying their name publicly."
              />
              <Toggle
                checked={form.showContributorNames}
                onChange={(value) => update('showContributorNames', value)}
                label="Show contributor names publicly"
                hint="Turn off to keep givers private on the wedding page."
              />
              <Toggle
                checked={form.showGuestbook}
                onChange={(value) => update('showGuestbook', value)}
                label="Publish the guestbook"
                hint="Approved messages appear on your public page."
              />
              <Toggle
                checked={form.showGoalAmounts}
                onChange={(value) => update('showGoalAmounts', value)}
                label="Show goal amounts"
                hint="Hide rupee targets and show only progress."
              />
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="panel p-6">
            <h2 className="font-serif text-xl">Cover photo</h2>
            <div className="mt-4 overflow-hidden border border-taupe/20 bg-sand/40">
              {form.coverImageUrl ? (
                <img
                  src={form.coverImageUrl}
                  alt="Wedding cover"
                  className="aspect-[4/3] w-full object-cover"
                />
              ) : (
                <div className="grid aspect-[4/3] place-items-center text-center">
                  <div>
                    <ImagePlus className="mx-auto h-6 w-6 text-taupe" strokeWidth={1.4} />
                    <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-taupe">
                      No cover yet
                    </p>
                  </div>
                </div>
              )}
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => void uploadCover(event)}
            />

            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                {uploading ? 'Uploading' : 'Upload image'}
              </Button>
              {form.coverImageUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => update('coverImageUrl', '')}
                >
                  Remove
                </Button>
              ) : null}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-taupe">
              JPG, PNG or WebP under 4 MB. Stored on the server and served from your own domain.
            </p>

            <Field label="Or paste an image URL" htmlFor="coverImageUrl" className="mt-4">
              <TextInput
                id="coverImageUrl"
                value={form.coverImageUrl}
                onChange={(event) => update('coverImageUrl', event.target.value)}
                placeholder="https://…"
              />
            </Field>
          </section>

          <section className="panel p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl">Events</h2>
              <Badge tone="muted">{events?.length ?? 0}</Badge>
            </div>

            {!events ? (
              <LoadingBlock label="Loading schedule" />
            ) : events.length === 0 ? (
              <p className="mt-3 text-sm text-taupe">
                Add mehendi, sangeet, the ceremony and the reception so guests know where to be.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {events.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-3 border-b border-taupe/15 pb-3 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm text-espresso">{entry.title}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-taupe">
                        {entry.eventDate ? <span>{formatDate(entry.eventDate)}</span> : null}
                        {entry.startTime ? <span>· {entry.startTime}</span> : null}
                        {entry.venue ? (
                          <span className="inline-flex items-center gap-1">
                            · <MapPin className="h-3 w-3" /> {entry.venue}
                          </span>
                        ) : null}
                      </p>
                      {entry.dressCode ? (
                        <p className="mt-0.5 text-[11px] italic text-taupe/90">{entry.dressCode}</p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeEvent(entry.id)}
                      aria-label={`Remove ${entry.title}`}
                      className="p-1.5 text-taupe/70 transition-colors hover:text-[#8c2f24]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 space-y-3 border-t border-taupe/15 pt-4">
              <TextInput
                value={eventDraft.title}
                onChange={(event) => setEventDraft({ ...eventDraft, title: event.target.value })}
                placeholder="Event name — Mehendi"
                aria-label="Event name"
              />
              <div className="grid grid-cols-2 gap-2">
                <TextInput
                  type="date"
                  value={eventDraft.eventDate}
                  onChange={(event) => setEventDraft({ ...eventDraft, eventDate: event.target.value })}
                  aria-label="Event date"
                />
                <TextInput
                  value={eventDraft.startTime}
                  onChange={(event) => setEventDraft({ ...eventDraft, startTime: event.target.value })}
                  placeholder="5:00 PM"
                  aria-label="Start time"
                />
              </div>
              <TextInput
                value={eventDraft.venue}
                onChange={(event) => setEventDraft({ ...eventDraft, venue: event.target.value })}
                placeholder="Venue"
                aria-label="Event venue"
              />
              <TextInput
                value={eventDraft.dressCode}
                onChange={(event) => setEventDraft({ ...eventDraft, dressCode: event.target.value })}
                placeholder="Dress code — pastel traditional"
                aria-label="Dress code"
              />
              <Button type="button" variant="outline" size="sm" full onClick={(event) => void addEvent(event as unknown as FormEvent)}>
                <CalendarPlus className="h-3.5 w-3.5" /> Add event
              </Button>
            </div>
          </section>

          <section className={cx('panel p-6', error && 'border-[#8c2f24]/40')}>
            {error ? (
              <p role="alert" className="mb-3 text-xs text-[#8c2f24]">
                {error}
              </p>
            ) : null}
            <Button type="submit" full loading={saving}>
              Save wedding details
            </Button>
            <p className="mt-3 text-center text-[10px] uppercase tracking-[0.14em] text-taupe">
              Changes are live immediately
            </p>
          </section>
        </div>
      </form>
    </div>
  );
}
