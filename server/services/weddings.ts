import { config } from '../config.js';
import type { Db } from '../db/index.js';
import type {
  ContributionRow,
  GuestMessageRow,
  PaymentRow,
  WeddingEventRow,
  WeddingRow,
  WishlistItemRow,
} from '../db/types.js';
import { forbidden, notFoundError } from '../lib/http.js';
import { slugify } from '../lib/util.js';

export function shareUrl(slug: string): string {
  return `${config.appUrl}/wedding/${slug}`;
}

export function serializeWedding(wedding: WeddingRow) {
  return {
    id: wedding.id,
    slug: wedding.slug,
    partnerOne: wedding.partner_one,
    partnerTwo: wedding.partner_two,
    weddingDate: wedding.wedding_date,
    venue: wedding.venue,
    city: wedding.city,
    country: wedding.country,
    story: wedding.story,
    description: wedding.description,
    coverImageUrl: wedding.cover_image_url,
    theme: wedding.theme,
    visibility: wedding.visibility,
    currency: wedding.currency,
    allowAnonymous: Boolean(wedding.allow_anonymous),
    showContributorNames: Boolean(wedding.show_contributor_names),
    showGuestbook: Boolean(wedding.show_guestbook),
    showGoalAmounts: Boolean(wedding.show_goal_amounts),
    thankYouNote: wedding.thank_you_note,
    createdAt: wedding.created_at,
    updatedAt: wedding.updated_at,
    shareUrl: shareUrl(wedding.slug),
  };
}

export interface WishlistItemView {
  id: string;
  weddingId: string;
  title: string;
  description: string | null;
  category: string;
  imageUrl: string | null;
  targetAmount: number;
  minContribution: number;
  allowOverfunding: boolean;
  status: string;
  visibility: string;
  sortOrder: number;
  contributed: number;
  remaining: number;
  progress: number;
  contributorCount: number;
  isFunded: boolean;
  createdAt: string;
}

type WishlistQueryRow = WishlistItemRow & { contributed: number; contributor_count: number };

export function serializeItem(row: WishlistQueryRow): WishlistItemView {
  const contributed = Number(row.contributed ?? 0);
  const target = Number(row.target_amount);
  const remaining = Math.max(0, target - contributed);
  return {
    id: row.id,
    weddingId: row.wedding_id,
    title: row.title,
    description: row.description,
    category: row.category,
    imageUrl: row.image_url,
    targetAmount: target,
    minContribution: Number(row.min_contribution ?? 0),
    allowOverfunding: Boolean(row.allow_overfunding),
    status: row.status,
    visibility: row.visibility,
    sortOrder: row.sort_order,
    contributed,
    remaining,
    progress: target > 0 ? Math.min(100, Math.round((contributed / target) * 1000) / 10) : 0,
    contributorCount: Number(row.contributor_count ?? 0),
    isFunded: contributed >= target,
    createdAt: row.created_at,
  };
}

const WISHLIST_SELECT = `
  SELECT i.*,
    COALESCE(SUM(CASE WHEN c.status = 'verified' THEN c.amount ELSE 0 END), 0) AS contributed,
    COUNT(DISTINCT CASE WHEN c.status = 'verified' THEN c.id END) AS contributor_count
  FROM wishlist_items i
  LEFT JOIN contributions c ON c.item_id = i.id
`;

export function listWishlist(db: Db, weddingId: string, includePrivate: boolean): WishlistItemView[] {
  const rows = db
    .prepare(
      `${WISHLIST_SELECT}
       WHERE i.wedding_id = ? ${includePrivate ? '' : "AND i.visibility = 'public' AND i.status != 'archived'"}
       GROUP BY i.id
       ORDER BY i.sort_order ASC, i.created_at ASC`,
    )
    .all(weddingId) as WishlistQueryRow[];
  return rows.map(serializeItem);
}

export function getItemView(db: Db, itemId: string): WishlistItemView | null {
  const row = db
    .prepare(`${WISHLIST_SELECT} WHERE i.id = ? GROUP BY i.id`)
    .get(itemId) as WishlistQueryRow | undefined;
  return row ? serializeItem(row) : null;
}

export interface Totals {
  raised: number;
  goal: number;
  contributorCount: number;
  contributionCount: number;
  itemCount: number;
  fundedCount: number;
  progress: number;
}

export function weddingTotals(db: Db, weddingId: string): Totals {
  const money = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS raised,
              COUNT(*) AS contribution_count,
              COUNT(DISTINCT guest_email) AS contributor_count
       FROM contributions WHERE wedding_id = ? AND status = 'verified'`,
    )
    .get(weddingId) as { raised: number; contribution_count: number; contributor_count: number };

  const items = listWishlist(db, weddingId, true).filter((item) => item.status !== 'archived');
  const goal = items.reduce((sum, item) => sum + item.targetAmount, 0);
  const fundedCount = items.filter((item) => item.isFunded).length;

  return {
    raised: Number(money.raised ?? 0),
    goal,
    contributorCount: Number(money.contributor_count ?? 0),
    contributionCount: Number(money.contribution_count ?? 0),
    itemCount: items.length,
    fundedCount,
    progress: goal > 0 ? Math.min(100, Math.round((Number(money.raised ?? 0) / goal) * 1000) / 10) : 0,
  };
}

export function serializeContribution(
  row: ContributionRow,
  options: { revealEmail: boolean; payment?: PaymentRow | null },
) {
  const payment = options.payment ?? null;
  return {
    id: row.id,
    itemId: row.item_id,
    itemTitle: (row as ContributionRow & { item_title?: string }).item_title ?? null,
    guestName: row.is_anonymous ? 'Anonymous Guest' : row.guest_name,
    guestEmail: options.revealEmail ? row.guest_email : maskEmail(row.guest_email),
    message: row.message,
    amount: row.amount,
    currency: row.currency,
    isAnonymous: Boolean(row.is_anonymous),
    status: row.status,
    receiptCode: row.receipt_code,
    createdAt: row.created_at,
    verifiedAt: row.verified_at,
    payment: payment
      ? {
          provider: payment.provider,
          status: payment.status,
          providerPaymentId: payment.provider_payment_id,
          method: payment.method,
          refundedAmount: payment.refunded_amount,
          signatureVerified: Boolean(payment.signature_verified),
        }
      : null,
  };
}

export function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!domain) return '••••';
  const visible = name.slice(0, 2);
  return `${visible}${'•'.repeat(Math.max(2, name.length - 2))}@${domain}`;
}

export function serializeMessage(row: GuestMessageRow) {
  return {
    id: row.id,
    guestName: row.is_anonymous ? 'Anonymous Guest' : row.guest_name,
    message: row.message,
    status: row.status,
    isAnonymous: Boolean(row.is_anonymous),
    createdAt: row.created_at,
    moderatedAt: row.moderated_at,
  };
}

export function serializeEvent(row: WeddingEventRow) {
  return {
    id: row.id,
    title: row.title,
    eventDate: row.event_date,
    startTime: row.start_time,
    venue: row.venue,
    address: row.address,
    dressCode: row.dress_code,
    notes: row.notes,
    sortOrder: row.sort_order,
  };
}

export function findWedding(db: Db, weddingId: string): WeddingRow {
  const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as
    | WeddingRow
    | undefined;
  if (!wedding) throw notFoundError('That wedding page no longer exists.');
  return wedding;
}

/** Throws unless the user owns or is a member of the wedding. */
export function assertWeddingAccess(db: Db, userId: string, weddingId: string): WeddingRow {
  const wedding = findWedding(db, weddingId);
  if (wedding.owner_id === userId) return wedding;
  const member = db
    .prepare('SELECT id FROM wedding_members WHERE wedding_id = ? AND user_id = ?')
    .get(weddingId, userId);
  if (!member) throw forbidden('You do not have access to this wedding.');
  return wedding;
}

export function userWeddings(db: Db, userId: string) {
  const rows = db
    .prepare(
      `SELECT w.* FROM weddings w
       WHERE w.owner_id = ?
          OR EXISTS (SELECT 1 FROM wedding_members m WHERE m.wedding_id = w.id AND m.user_id = ?)
       ORDER BY w.created_at DESC`,
    )
    .all(userId, userId) as WeddingRow[];
  return rows.map((row) => ({
    ...serializeWedding(row),
    totals: weddingTotals(db, row.id),
    isOwner: row.owner_id === userId,
  }));
}

export function uniqueSlug(db: Db, base: string): string {
  const root = slugify(base) || 'our-wedding';
  let candidate = root;
  let counter = 2;
  while (db.prepare('SELECT id FROM weddings WHERE slug = ?').get(candidate)) {
    candidate = `${root}-${counter}`;
    counter += 1;
  }
  return candidate;
}

export function analyticsFor(db: Db, weddingId: string) {
  const totals = weddingTotals(db, weddingId);

  const visits = db
    .prepare(
      `SELECT COUNT(*) AS total, COUNT(DISTINCT visitor_key) AS unique_visitors
       FROM page_views WHERE wedding_id = ?`,
    )
    .get(weddingId) as { total: number; unique_visitors: number };

  const visitsSeries = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS views, COUNT(DISTINCT visitor_key) AS visitors
       FROM page_views
       WHERE wedding_id = ? AND created_at >= ?
       GROUP BY date ORDER BY date ASC`,
    )
    .all(weddingId, daysAgo(14)) as { date: string; views: number; visitors: number }[];

  const contributionSeries = db
    .prepare(
      `SELECT substr(verified_at, 1, 10) AS date, SUM(amount) AS amount, COUNT(*) AS count
       FROM contributions
       WHERE wedding_id = ? AND status = 'verified' AND verified_at >= ?
       GROUP BY date ORDER BY date ASC`,
    )
    .all(weddingId, daysAgo(14)) as { date: string; amount: number; count: number }[];

  const categoryBreakdown = db
    .prepare(
      `SELECT i.category AS category, COALESCE(SUM(c.amount), 0) AS amount
       FROM wishlist_items i
       LEFT JOIN contributions c ON c.item_id = i.id AND c.status = 'verified'
       WHERE i.wedding_id = ?
       GROUP BY i.category`,
    )
    .all(weddingId) as { category: string; amount: number }[];

  const topItems = listWishlist(db, weddingId, true)
    .filter((item) => item.status !== 'archived')
    .sort((a, b) => b.contributed - a.contributed)
    .slice(0, 5)
    .map((item) => ({
      id: item.id,
      title: item.title,
      contributed: item.contributed,
      targetAmount: item.targetAmount,
      progress: item.progress,
    }));

  return {
    visits: {
      total: Number(visits.total ?? 0),
      unique: Number(visits.unique_visitors ?? 0),
      series: visitsSeries,
    },
    contributions: {
      total: totals.raised,
      count: totals.contributionCount,
      contributors: totals.contributorCount,
      series: contributionSeries,
    },
    wishlist: {
      items: totals.itemCount,
      funded: totals.fundedCount,
      goal: totals.goal,
      raised: totals.raised,
      progress: totals.progress,
    },
    conversionRate:
      visits.unique_visitors > 0
        ? Math.round((totals.contributorCount / Number(visits.unique_visitors)) * 1000) / 10
        : 0,
    categories: categoryBreakdown,
    topItems,
  };
}

function daysAgo(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export function formatInr(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(paise / 100);
}
