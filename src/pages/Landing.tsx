import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CreditCard,
  Gift,
  Heart,
  Minus,
  Plus,
  Quote,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Photo, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { Badge, Button, Divider, Progress, SectionHeading } from '../components/ui';
import { http } from '../lib/api';
import { inrShort } from '../lib/format';
import type { PublicStats } from '../lib/types';

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1583939003579-730e3918a45a?auto=format&fit=crop&w=1200&q=80';
const HERO_IMAGE_SMALL =
  'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80';
const INTRO_IMAGE =
  'https://images.unsplash.com/photo-1606800052052-a08af7148866?auto=format&fit=crop&w=1200&q=80';

const steps = [
  {
    title: 'Create your wedding page',
    body: 'Add your names, the date, your story and a photograph. AAVIRA gives you a shareable page at aavira.com/wedding/your-names.',
  },
  {
    title: 'Curate what you truly want',
    body: 'Group your wishlist into physical gifts, experiences and personal goals. Set a target for each and let guests contribute any amount.',
  },
  {
    title: 'Share with the people you love',
    body: 'Send one elegant link on WhatsApp or your invitation. Guests browse, gift and leave a message — no account, no app, no confusion.',
  },
  {
    title: 'Watch the wishes arrive',
    body: 'Contributions are verified before they count. Track progress, thank guests and see your goals fill up in real time.',
  },
];

const coupleBenefits = [
  'A wishlist that reflects your real life, not a registry of duplicates',
  'Group gifting for the bigger things — a sofa, a honeymoon, a first home fund',
  'Every contribution verified through the payment gateway before it counts',
  'Guestbook wishes and privacy controls in one calm dashboard',
];

const guestBenefits = [
  'Browse the whole wedding page without creating an account',
  'Contribute any amount from ₹500 upwards, in under a minute',
  'Leave a personal note that appears on the couple’s guestbook',
  'An instant receipt by email and a shareable confirmation',
];

const examples = [
  {
    title: 'A week in Kyoto',
    category: 'Experience',
    target: 24000000,
    raised: 15600000,
    image: 'https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=900&q=80',
    note: 'Honeymoon · 6 guests gifting',
  },
  {
    title: 'The teak dining table',
    category: 'Physical gift',
    target: 8500000,
    raised: 5100000,
    image: 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&w=900&q=80',
    note: 'Furniture · 4 guests gifting',
  },
  {
    title: 'Our first home fund',
    category: 'Personal goal',
    target: 50000000,
    raised: 21200000,
    image: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=900&q=80',
    note: 'Savings · 11 guests gifting',
  },
];

const plans = [
  {
    name: 'Complimentary',
    price: '₹0',
    cadence: 'forever',
    description: 'For couples planning a small, intimate celebration.',
    features: ['Wedding page & story', 'Up to 10 wishlist items', 'Guestbook', 'Contribution tracking'],
    cta: 'Start free',
    highlight: false,
  },
  {
    name: 'Signature',
    price: '₹4,900',
    cadence: 'one-time',
    description: 'The complete AAVIRA experience for most weddings.',
    features: [
      'Unlimited wishlist items',
      'Group gifting & goals',
      'Custom themes and cover photography',
      'Analytics and guest insights',
      'Priority support',
    ],
    cta: 'Choose Signature',
    highlight: true,
  },
  {
    name: 'Atelier',
    price: '₹9,900',
    cadence: 'one-time',
    description: 'For multi-event weddings and destination celebrations.',
    features: [
      'Everything in Signature',
      'Multiple events & schedules',
      'Private, invitation-only pages',
      'Co-branded receipts',
      'Dedicated concierge',
    ],
    cta: 'Choose Atelier',
    highlight: false,
  },
];

const faqs = [
  {
    q: 'Do guests need to create an account?',
    a: 'No. Guests open your wedding link, choose a gift and contribute. Only couples sign in, because they need a dashboard to manage the wishlist and read their guestbook.',
  },
  {
    q: 'How does group gifting work?',
    a: 'Each wishlist item carries a target. Several guests can contribute any amount towards it, and the progress bar updates as each payment is verified. You can allow the total to exceed the target for a generous buffer, or cap it at the target.',
  },
  {
    q: 'Is my money safe, and when does it count?',
    a: 'Payments are created as orders on the payment gateway and verified on the server using signed responses and webhooks. A contribution only counts towards progress once verification succeeds — never from a browser success message alone.',
  },
  {
    q: 'Can we keep the page private?',
    a: 'Yes. Each wedding can be public, unlisted (link-only) or private. You also choose whether guest names and messages appear publicly, and whether anonymous contributions are allowed.',
  },
  {
    q: 'Are payments live?',
    a: 'This build runs in sandbox mode. Orders and signatures are real, but no money is collected. Adding live Razorpay keys and webhook secrets is a configuration change, not a code change.',
  },
  {
    q: 'What about international guests?',
    a: 'Amounts are stored in minor units with an ISO currency per wedding, so a second currency or gateway can be enabled without reshaping the data model.',
  },
];

export default function Landing() {
  const [stats, setStats] = useState<PublicStats | null>(null);

  useEffect(() => {
    let active = true;
    http
      .get<{ stats: PublicStats }>('/api/public/stats')
      .then((data) => active && setStats(data.stats))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-ivory">
      <SiteHeader />
      <main>
        {/* ---------------------------------------------------------- hero */}
        <section className="relative overflow-hidden pb-16 pt-10 sm:pt-16">
          <div className="shell grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="reveal">
              <p className="eyebrow">Digital wedding gifting · India</p>
              <h1 className="mt-5 font-serif text-[2.9rem] leading-[1.03] tracking-[-0.01em] sm:text-6xl lg:text-[4.35rem]">
                Make every wish
                <span className="block italic text-taupe">meaningful.</span>
              </h1>
              <p className="mt-7 max-w-xl text-[1.02rem] leading-relaxed text-taupe">
                AAVIRA gives your wedding a beautiful home online — a page for your story, a wishlist of
                gifts, experiences and life goals, and a gracious way for everyone you love to contribute
                to them.
              </p>

              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Button to="/register" size="lg">
                  Create your wedding page
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
                <Button to="/wedding/ananya-and-arjun" variant="outline" size="lg">
                  See a live example
                </Button>
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3 text-[11px] uppercase tracking-[0.16em] text-taupe">
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5" /> Verified payments
                </span>
                <span className="inline-flex items-center gap-2">
                  <Users className="h-3.5 w-3.5" /> Group gifting
                </span>
                <span className="inline-flex items-center gap-2">
                  <Heart className="h-3.5 w-3.5" /> No guest sign-up
                </span>
              </div>
            </div>

            <div className="relative">
              <Photo
                src={HERO_IMAGE}
                alt="An Indian couple on their wedding day"
                className="aspect-[4/5] w-full shadow-[var(--shadow-lift)]"
              />
              <Photo
                src={HERO_IMAGE_SMALL}
                alt="A quiet moment between a bride and groom"
                className="absolute -bottom-10 -left-4 hidden aspect-[3/4] w-[38%] border-[6px] border-ivory shadow-[var(--shadow-soft)] sm:block"
              />
              <div className="absolute -bottom-6 right-4 w-[62%] max-w-[17rem] border border-taupe/25 bg-cream/97 p-5 shadow-[var(--shadow-soft)] backdrop-blur-sm sm:-right-6">
                <p className="text-[9px] uppercase tracking-[0.2em] text-taupe">Live wishlist</p>
                <p className="mt-2 font-serif text-lg leading-snug">A week in Kyoto</p>
                <Progress value={65} className="mt-3" />
                <p className="mt-2 text-[11px] text-taupe">
                  ₹1,56,000 of ₹2,40,000 · 6 guests
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------- stats */}
        <section className="mt-10 border-y border-taupe/25 bg-cream/60">
          <div className="shell grid grid-cols-2 gap-y-8 py-9 md:grid-cols-4">
            <HeroStat label="Weddings hosted" value={stats ? String(stats.weddings) : '—'} />
            <HeroStat
              label="Verified contributions"
              value={stats ? String(stats.contributions) : '—'}
            />
            <HeroStat label="Wishes gifted" value={stats ? String(stats.wishes) : '—'} />
            <HeroStat
              label="Contributed in sandbox"
              value={stats ? inrShort(stats.raised) : '—'}
            />
          </div>
        </section>

        {/* --------------------------------------------------------- intro */}
        <section className="shell grid gap-14 py-20 md:py-28 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <Photo
            src={INTRO_IMAGE}
            alt="Hands joined during a wedding ceremony"
            className="aspect-[5/6] w-full"
          />
          <div>
            <p className="eyebrow">The AAVIRA idea</p>
            <h2 className="mt-4 font-serif text-4xl leading-tight sm:text-[3rem]">
              A wedding is a beginning.
              <span className="block italic text-taupe">Gifts should help it start well.</span>
            </h2>
            <div className="mt-7 space-y-5 text-[0.975rem] leading-relaxed text-taupe">
              <p>
                Indian weddings gather more generosity than almost any other moment in a family’s life. Yet
                it often arrives as the fourth dinner set, a duplicate appliance, or cash in an envelope
                nobody records.
              </p>
              <p>
                AAVIRA replaces that with something considered: a wishlist the couple actually chose, priced
                honestly, and open to contributions of any size. Guests give with confidence, couples begin
                with exactly what they need.
              </p>
            </div>
            <div className="mt-8 flex items-center gap-4 border-l-2 border-champagne pl-5">
              <Quote className="h-5 w-5 shrink-0 text-champagne" />
              <p className="font-serif text-xl italic leading-snug text-espresso">
                “Every gift on our list was something we had already imagined for our first year together.”
              </p>
            </div>
          </div>
        </section>

        {/* ----------------------------------------------------- how it works */}
        <section id="how-it-works" className="border-t border-taupe/20 bg-cream/50 py-20 md:py-28">
          <div className="shell">
            <SectionHeading
              eyebrow="How it works"
              title="Four steps, one elegant link"
              description="From a blank page to a shared wishlist in an evening. AAVIRA handles the guest experience so you can be present for your wedding."
            />
            <ol className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((step, index) => (
                <li key={step.title} className="border-t border-taupe/30 pt-6">
                  <span className="font-serif text-4xl text-champagne">0{index + 1}</span>
                  <h3 className="mt-4 font-serif text-2xl leading-snug">{step.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-taupe">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ------------------------------------------------------- benefits */}
        <section id="couples" className="shell py-20 md:py-28">
          <div className="grid gap-8 lg:grid-cols-2">
            <BenefitPanel
              eyebrow="For couples"
              title="A registry you would actually choose"
              items={coupleBenefits}
              footnote="Includes a dashboard with countdown, contributions, guestbook and analytics."
              tone="dark"
            />
            <BenefitPanel
              eyebrow="For guests"
              title="Giving that feels considered"
              items={guestBenefits}
              footnote="No app, no account, no awkward questions about what to buy."
              tone="light"
            />
          </div>
        </section>

        {/* ------------------------------------------------------- wishlists */}
        <section id="wishlists" className="border-y border-taupe/20 bg-cream/50 py-20 md:py-28">
          <div className="shell">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <SectionHeading
                eyebrow="Wishlists"
                title="Gifts, experiences and the life after"
                description="Three categories, each with its own contribution logic — so a honeymoon and a dining table can sit side by side without either feeling transactional."
              />
              <Button to="/wedding/ananya-and-arjun" variant="outline" size="sm">
                Browse a real wishlist
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {examples.map((example) => {
                const progress = Math.round((example.raised / example.target) * 100);
                return (
                  <article key={example.title} className="group">
                    <Photo
                      src={example.image}
                      alt={example.title}
                      className="aspect-[4/3] w-full transition-transform duration-700 group-hover:scale-[1.015]"
                    >
                      <span className="absolute left-3 top-3 bg-ivory/92 px-2.5 py-1 text-[9px] uppercase tracking-[0.16em] text-espresso">
                        {example.category}
                      </span>
                    </Photo>
                    <div className="mt-4">
                      <h3 className="font-serif text-2xl leading-snug">{example.title}</h3>
                      <p className="mt-1 text-[11px] uppercase tracking-[0.14em] text-taupe">{example.note}</p>
                      <Progress value={progress} className="mt-4" />
                      <div className="mt-2 flex items-baseline justify-between text-xs text-taupe">
                        <span>{inrShort(example.raised)} raised</span>
                        <span>of {inrShort(example.target)}</span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="mt-12 grid gap-4 border border-taupe/25 bg-ivory/70 p-6 sm:grid-cols-3">
              <CategoryNote
                title="Physical gifts"
                body="Furniture, appliances, kitchen and home essentials — with images so guests know exactly what they are funding."
              />
              <CategoryNote
                title="Experiences"
                body="Honeymoons, travel, dining and adventures, funded in parts by the people who want to send you somewhere."
              />
              <CategoryNote
                title="Personal goals"
                body="A first-home fund, savings targets and milestones you define, with privacy controls per item."
              />
            </div>
          </div>
        </section>

        {/* --------------------------------------------------- group gifting */}
        <section id="group-gifting" className="bg-sage py-20 text-ivory md:py-28">
          <div className="shell grid gap-14 lg:grid-cols-[1fr_0.85fr] lg:items-center">
            <div>
              <p className="eyebrow text-champagne">Group gifting</p>
              <h2 className="mt-4 font-serif text-4xl leading-tight sm:text-[3rem]">
                One sofa. Forty friends.
                <span className="block italic text-champagne">One graceful total.</span>
              </h2>
              <p className="mt-6 max-w-xl text-[0.975rem] leading-relaxed text-ivory/70">
                Big gifts are rarely a single guest’s decision. AAVIRA lets any number of people contribute
                any amount towards the same item, aggregating only verified payments. When the target is
                met, the item closes itself — or stays open, if you would rather have the buffer.
              </p>
              <ul className="mt-8 space-y-3">
                {[
                  'Contributions aggregated per item, in real time',
                  'Overfunding controlled by a per-item policy',
                  'Completed items marked automatically',
                  'Refunds tracked against the original payment',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm text-ivory/80">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-champagne" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="border border-ivory/15 bg-ivory/[0.06] p-6 backdrop-blur-sm sm:p-8">
              <p className="text-[10px] uppercase tracking-[0.2em] text-champagne">The teak dining table</p>
              <p className="mt-3 font-serif text-3xl">₹85,000</p>
              <Progress value={78} className="mt-5 bg-ivory/15" tone="gold" />
              <p className="mt-3 text-xs text-ivory/60">₹66,000 of ₹85,000 · 7 contributors</p>
              <Divider className="my-6 bg-ivory/12" />
              <ul className="space-y-4">
                {[
                  { name: 'Meera & Rohan', amount: 1500000, note: 'For the Sunday lunches.' },
                  { name: 'The Kapoor family', amount: 2100000, note: 'With all our love.' },
                  { name: 'Anonymous', amount: 500000, note: '' },
                ].map((gift) => (
                  <li key={gift.name} className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm text-ivory/90">{gift.name}</p>
                      {gift.note ? <p className="mt-0.5 text-xs italic text-ivory/50">{gift.note}</p> : null}
                    </div>
                    <p className="shrink-0 font-serif text-lg text-champagne">{inrShort(gift.amount)}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------- page previews */}
        <section className="shell py-20 md:py-28">
          <SectionHeading
            eyebrow="The wedding page"
            title="A page worth sharing"
            description="Cover photograph, your story, the events, the wishlist and the guestbook — designed for a phone first, because that is where your guests will open it."
            align="center"
          />

          <div className="mt-14 grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div className="relative border border-taupe/25 bg-cream p-3 shadow-[var(--shadow-soft)]">
              <div className="flex items-center gap-1.5 border-b border-taupe/20 px-2 pb-2.5">
                <span className="h-2 w-2 rounded-full bg-taupe/35" />
                <span className="h-2 w-2 rounded-full bg-taupe/25" />
                <span className="h-2 w-2 rounded-full bg-taupe/15" />
                <span className="ml-3 truncate text-[10px] tracking-wide text-taupe">
                  aavira.com/wedding/ananya-and-arjun
                </span>
              </div>
              <Photo
                src="https://images.unsplash.com/photo-1522673607200-164d1b6ce486?auto=format&fit=crop&w=1200&q=80"
                alt="Wedding page cover preview"
                className="mt-3 aspect-[16/10] w-full"
              >
                <div className="absolute inset-0 bg-gradient-to-t from-espresso/70 via-espresso/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 text-center">
                  <p className="text-[9px] uppercase tracking-[0.3em] text-champagne">Together with their families</p>
                  <p className="mt-2 font-serif text-3xl text-ivory sm:text-4xl">Ananya & Arjun</p>
                  <p className="mt-1 text-[10px] uppercase tracking-[0.22em] text-ivory/70">
                    14 February 2027 · Udaipur
                  </p>
                </div>
              </Photo>
              <div className="grid grid-cols-3 gap-2 p-3">
                {['Our story', 'Wishlist', 'Guestbook'].map((tab, index) => (
                  <div
                    key={tab}
                    className={`px-3 py-2 text-center text-[10px] uppercase tracking-[0.14em] ${
                      index === 1 ? 'bg-sage text-ivory' : 'bg-ivory text-taupe'
                    }`}
                  >
                    {tab}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <ul className="space-y-6">
                {[
                  {
                    title: 'Mobile-first by design',
                    body: 'Every layout, form and checkout step is built for a thumb on a phone in a crowded hall.',
                  },
                  {
                    title: 'Privacy you control',
                    body: 'Public, unlisted or private pages. Choose what guests see, and whether names appear with gifts.',
                  },
                  {
                    title: 'One link, everywhere',
                    body: 'Share on WhatsApp, in a printed invite, or as a QR code at the reception.',
                  },
                ].map((item) => (
                  <li key={item.title} className="border-l border-champagne pl-5">
                    <h3 className="font-serif text-xl">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-taupe">{item.body}</p>
                  </li>
                ))}
              </ul>
              <Button to="/wedding/ananya-and-arjun" variant="outline" size="sm" className="mt-8">
                Open the example page
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------- pricing */}
        <section id="pricing" className="border-y border-taupe/20 bg-cream/50 py-20 md:py-28">
          <div className="shell">
            <SectionHeading
              eyebrow="Pricing"
              title="Considered, not complicated"
              description="One payment for your page. Guests contribute directly to the gifts — AAVIRA never takes a cut of what they give in this build."
              align="center"
            />

            <div className="mt-14 grid gap-6 lg:grid-cols-3">
              {plans.map((plan) => (
                <div
                  key={plan.name}
                  className={`flex flex-col border p-7 ${
                    plan.highlight
                      ? 'border-sage bg-sage text-ivory shadow-[var(--shadow-lift)]'
                      : 'border-taupe/25 bg-ivory'
                  }`}
                >
                  {plan.highlight ? (
                    <Badge tone="gold" className="mb-5 w-fit">
                      Most chosen
                    </Badge>
                  ) : (
                    <span className="mb-5 block h-[26px]" />
                  )}
                  <h3 className={`font-serif text-2xl ${plan.highlight ? 'text-ivory' : ''}`}>{plan.name}</h3>
                  <p className={`mt-1 text-xs leading-relaxed ${plan.highlight ? 'text-ivory/60' : 'text-taupe'}`}>
                    {plan.description}
                  </p>
                  <div className="mt-6 flex items-baseline gap-2">
                    <span className="font-serif text-4xl">{plan.price}</span>
                    <span className={`text-[10px] uppercase tracking-[0.16em] ${plan.highlight ? 'text-champagne' : 'text-taupe'}`}>
                      {plan.cadence}
                    </span>
                  </div>
                  <ul className="mt-6 flex-1 space-y-2.5">
                    {plan.features.map((feature) => (
                      <li
                        key={feature}
                        className={`flex items-start gap-2.5 text-sm ${plan.highlight ? 'text-ivory/80' : 'text-taupe'}`}
                      >
                        <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${plan.highlight ? 'text-champagne' : 'text-sage'}`} />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Button
                    to="/register"
                    variant={plan.highlight ? 'gold' : 'outline'}
                    className="mt-8"
                    full
                  >
                    {plan.cta}
                  </Button>
                </div>
              ))}
            </div>
            <p className="mt-6 text-center text-[11px] text-taupe">
              Pricing shown for illustration. Payments in this build run in sandbox mode.
            </p>
          </div>
        </section>

        {/* ------------------------------------------------------------- faq */}
        <section id="faq" className="shell grid gap-12 py-20 md:py-28 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading
            eyebrow="Questions"
            title="Everything couples ask first"
            description="If something is still unclear, our support desk is one message away."
          />
          <div className="border-t border-taupe/25">
            {faqs.map((faq) => (
              <FaqItem key={faq.q} question={faq.q} answer={faq.a} />
            ))}
          </div>
        </section>

        {/* -------------------------------------------------------- final cta */}
        <section className="relative overflow-hidden bg-espresso py-20 text-ivory md:py-24">
          <div className="shell relative flex flex-col items-center text-center">
            <Sparkles className="h-5 w-5 text-champagne" />
            <h2 className="mt-5 max-w-3xl font-serif text-4xl leading-tight sm:text-[3.25rem]">
              Begin with the wishes that matter
            </h2>
            <p className="mt-5 max-w-xl text-[0.975rem] leading-relaxed text-ivory/65">
              Create your AAVIRA page in minutes. Add your first gifts, share one link, and let the people
              who love you take part in the life you are starting.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Button to="/register" variant="gold" size="lg">
                Create your wedding page
              </Button>
              <Button to="/login" variant="ghost" size="lg" className="text-ivory hover:bg-ivory/10">
                Sign in
              </Button>
            </div>
            <p className="mt-6 inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-ivory/40">
              <CreditCard className="h-3.5 w-3.5" /> Razorpay sandbox · verified server-side
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-1 sm:px-4">
      <p className="font-serif text-3xl leading-none text-espresso sm:text-4xl">{value}</p>
      <p className="mt-2 text-[10px] uppercase tracking-[0.16em] text-taupe">{label}</p>
    </div>
  );
}

function BenefitPanel({
  eyebrow,
  title,
  items,
  footnote,
  tone,
}: {
  eyebrow: string;
  title: string;
  items: string[];
  footnote: string;
  tone: 'dark' | 'light';
}) {
  const dark = tone === 'dark';
  return (
    <div
      className={`flex h-full flex-col justify-between border p-8 sm:p-10 ${
        dark ? 'border-sage bg-sage text-ivory' : 'border-taupe/25 bg-cream/70'
      }`}
    >
      <div>
        <p className={`eyebrow ${dark ? 'text-champagne' : ''}`}>{eyebrow}</p>
        <h3 className="mt-3 font-serif text-3xl leading-snug">{title}</h3>
        <ul className="mt-7 space-y-4">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-3">
              <span
                className={`mt-1.5 h-1 w-4 shrink-0 ${dark ? 'bg-champagne' : 'bg-taupe'}`}
                aria-hidden="true"
              />
              <span className={`text-sm leading-relaxed ${dark ? 'text-ivory/80' : 'text-taupe'}`}>{item}</span>
            </li>
          ))}
        </ul>
      </div>
      <p
        className={`mt-8 border-t pt-5 text-[11px] leading-relaxed ${
          dark ? 'border-ivory/15 text-ivory/50' : 'border-taupe/20 text-taupe'
        }`}
      >
        {footnote}
      </p>
    </div>
  );
}

function CategoryNote({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex gap-3">
      <Gift className="mt-0.5 h-4 w-4 shrink-0 text-taupe" />
      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-espresso">{title}</p>
        <p className="mt-1.5 text-xs leading-relaxed text-taupe">{body}</p>
      </div>
    </div>
  );
}

function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-taupe/25">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-start justify-between gap-6 py-5 text-left"
        aria-expanded={open}
      >
        <span className="font-serif text-xl leading-snug text-espresso">{question}</span>
        {open ? (
          <Minus className="mt-1 h-4 w-4 shrink-0 text-taupe" />
        ) : (
          <Plus className="mt-1 h-4 w-4 shrink-0 text-taupe" />
        )}
      </button>
      {open ? <p className="max-w-2xl pb-6 text-sm leading-relaxed text-taupe">{answer}</p> : null}
    </div>
  );
}
