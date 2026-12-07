import { Router } from 'express';
import type { Request } from 'express';
import { requireAuth } from '../auth/session.js';
import type { Db } from '../db/index.js';
import type {
  ContributionRow,
  GuestMessageRow,
  PaymentRow,
  WeddingEventRow,
  WeddingRow,
} from '../db/types.js';
import { badRequest, conflict, handler, notFoundError, pageMeta, pagination, parse } from '../lib/http.js';
import { newId, nowIso } from '../lib/util.js';
import {
  guestMessageSchema,
  moderateMessageSchema,
  weddingCreateSchema,
  weddingEventSchema,
  weddingUpdateSchema,
  wishlistItemSchema,
  wishlistUpdateSchema,
} from '../lib/validate.js';
import { recordAudit } from '../services/audit.js';
import {
  analyticsFor,
  assertWeddingAccess,
  findWedding,
  getItemView,
  listWishlist,
  serializeContribution,
  serializeEvent,
  serializeMessage,
  serializeWedding,
  uniqueSlug,
  userWeddings,
  weddingTotals,
} from '../services/weddings.js';

export const weddingsRouter = Router();
weddingsRouter.use(requireAuth);

const WEDDING_COLUMNS: Record<string, string> = {
  partnerOne: 'partner_one',
  partnerTwo: 'partner_two',
  weddingDate: 'wedding_date',
  venue: 'venue',
  city: 'city',
  country: 'country',
  story: 'story',
  description: 'description',
  coverImageUrl: 'cover_image_url',
  theme: 'theme',
  visibility: 'visibility',
  allowAnonymous: 'allow_anonymous',
  showContributorNames: 'show_contributor_names',
  showGuestbook: 'show_guestbook',
  showGoalAmounts: 'show_goal_amounts',
  thankYouNote: 'thank_you_note',
};

const BOOLEAN_FIELDS = new Set([
  'allowAnonymous',
  'showContributorNames',
  'showGuestbook',
  'showGoalAmounts',
]);

const ITEM_COLUMNS: Record<string, string> = {
  title: 'title',
  description: 'description',
  category: 'category',
  imageUrl: 'image_url',
  targetAmount: 'target_amount',
  minContribution: 'min_contribution',
  allowOverfunding: 'allow_overfunding',
  visibility: 'visibility',
  status: 'status',
  sortOrder: 'sort_order',
};

function buildUpdate(
  input: Record<string, unknown>,
  columns: Record<string, string>,
  booleans: Set<string>,
): { clause: string; values: unknown[] } {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(columns)) {
    if (!(key in input) || input[key] === undefined) continue;
    sets.push(`${column} = ?`);
    const value = input[key];
    values.push(booleans.has(key) ? (value ? 1 : 0) : value);
  }
  return { clause: sets.join(', '), values };
}

function weddingFor(req: Request): WeddingRow {
  return assertWeddingAccess(req.db, req.user!.id, String(req.params.weddingId));
}

/* ------------------------------------------------------------------ weddings */

weddingsRouter.get(
  '/',
  handler(async (req, res) => {
    res.json({ weddings: userWeddings(req.db, req.user!.id) });
  }),
);

weddingsRouter.post(
  '/',
  handler(async (req, res) => {
    const input = parse(weddingCreateSchema, req.body);
    const db = req.db;
    const userId = req.user!.id;

    let slug = input.slug ?? uniqueSlug(db, `${input.partnerOne}-and-${input.partnerTwo}`);
    if (input.slug && db.prepare('SELECT id FROM weddings WHERE slug = ?').get(input.slug)) {
      throw conflict('That wedding link is already taken. Please choose another.');
    }
    slug = uniqueSlug(db, slug);

    const id = newId('wed');
    const now = nowIso();

    db.transaction(() => {
      db.prepare(
        `INSERT INTO weddings (
           id, slug, owner_id, partner_one, partner_two, wedding_date, venue, city, country,
           story, description, cover_image_url, theme, visibility, allow_anonymous,
           show_contributor_names, show_guestbook, show_goal_amounts, thank_you_note,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        slug,
        userId,
        input.partnerOne,
        input.partnerTwo,
        input.weddingDate ?? null,
        input.venue ?? null,
        input.city ?? null,
        input.country ?? 'India',
        input.story ?? null,
        input.description ?? null,
        input.coverImageUrl ?? null,
        input.theme ?? 'ivory',
        input.visibility ?? 'public',
        input.allowAnonymous === false ? 0 : 1,
        input.showContributorNames === false ? 0 : 1,
        input.showGuestbook === false ? 0 : 1,
        input.showGoalAmounts === false ? 0 : 1,
        input.thankYouNote ?? null,
        now,
        now,
      );
      db.prepare(
        `INSERT INTO wedding_members (id, wedding_id, user_id, role, created_at) VALUES (?, ?, ?, 'owner', ?)`,
      ).run(newId('mem'), id, userId, now);
    })();

    recordAudit(db, {
      actorId: userId,
      actorEmail: req.user!.email,
      action: 'wedding.created',
      entityType: 'wedding',
      entityId: id,
      ip: req.ip,
    });

    const wedding = findWedding(db, id);
    res.status(201).json({ wedding: serializeWedding(wedding), totals: weddingTotals(db, id) });
  }),
);

weddingsRouter.get(
  '/:weddingId',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const db = req.db;
    const messages = db
      .prepare('SELECT * FROM guest_messages WHERE wedding_id = ? ORDER BY created_at DESC LIMIT 12')
      .all(wedding.id) as GuestMessageRow[];
    const events = db
      .prepare('SELECT * FROM wedding_events WHERE wedding_id = ? ORDER BY sort_order ASC, event_date ASC')
      .all(wedding.id) as WeddingEventRow[];

    res.json({
      wedding: serializeWedding(wedding),
      totals: weddingTotals(db, wedding.id),
      wishlist: listWishlist(db, wedding.id, true),
      messages: messages.map(serializeMessage),
      events: events.map(serializeEvent),
      isOwner: wedding.owner_id === req.user!.id,
    });
  }),
);

weddingsRouter.patch(
  '/:weddingId',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const input = parse(weddingUpdateSchema, req.body);
    const { clause, values } = buildUpdate(input, WEDDING_COLUMNS, BOOLEAN_FIELDS);

    if (clause) {
      req.db
        .prepare(`UPDATE weddings SET ${clause}, updated_at = ? WHERE id = ?`)
        .run(...values, nowIso(), wedding.id);
      recordAudit(req.db, {
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'wedding.updated',
        entityType: 'wedding',
        entityId: wedding.id,
        metadata: { fields: Object.keys(input) },
        ip: req.ip,
      });
    }

    res.json({ wedding: serializeWedding(findWedding(req.db, wedding.id)) });
  }),
);

weddingsRouter.delete(
  '/:weddingId',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    if (wedding.owner_id !== req.user!.id) {
      throw badRequest('Only the wedding owner can delete this page.');
    }
    req.db.prepare('DELETE FROM weddings WHERE id = ?').run(wedding.id);
    recordAudit(req.db, {
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'wedding.deleted',
      entityType: 'wedding',
      entityId: wedding.id,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

/* ------------------------------------------------------------------ wishlist */

weddingsRouter.get(
  '/:weddingId/wishlist',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    res.json({ items: listWishlist(req.db, wedding.id, true) });
  }),
);

weddingsRouter.post(
  '/:weddingId/wishlist',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const input = parse(wishlistItemSchema, req.body);
    const id = newId('item');
    const now = nowIso();
    const nextSort = (
      req.db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM wishlist_items WHERE wedding_id = ?')
        .get(wedding.id) as { next: number }
    ).next;

    req.db.prepare(
      `INSERT INTO wishlist_items (
         id, wedding_id, title, description, category, image_url, target_amount, min_contribution,
         allow_overfunding, status, visibility, sort_order, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      wedding.id,
      input.title,
      input.description ?? null,
      input.category,
      input.imageUrl ?? null,
      input.targetAmount,
      input.minContribution ?? 0,
      input.allowOverfunding ? 1 : 0,
      input.status ?? 'active',
      input.visibility ?? 'public',
      input.sortOrder ?? nextSort,
      now,
      now,
    );

    recordAudit(req.db, {
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'wishlist.item_created',
      entityType: 'wishlist_item',
      entityId: id,
      metadata: { weddingId: wedding.id, title: input.title },
      ip: req.ip,
    });

    res.status(201).json({ item: getItemView(req.db, id) });
  }),
);

weddingsRouter.patch(
  '/:weddingId/wishlist/:itemId',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const input = parse(wishlistUpdateSchema, req.body);
    const existing = req.db
      .prepare('SELECT id FROM wishlist_items WHERE id = ? AND wedding_id = ?')
      .get(String(req.params.itemId), wedding.id);
    if (!existing) throw notFoundError('That wishlist item no longer exists.');

    const { clause, values } = buildUpdate(input, ITEM_COLUMNS, new Set(['allowOverfunding']));
    if (clause) {
      req.db
        .prepare(`UPDATE wishlist_items SET ${clause}, updated_at = ? WHERE id = ?`)
        .run(...values, nowIso(), String(req.params.itemId));
      recordAudit(req.db, {
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'wishlist.item_updated',
        entityType: 'wishlist_item',
        entityId: String(req.params.itemId),
        metadata: { fields: Object.keys(input) },
        ip: req.ip,
      });
    }

    res.json({ item: getItemView(req.db, String(req.params.itemId)) });
  }),
);

weddingsRouter.delete(
  '/:weddingId/wishlist/:itemId',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const itemId = String(req.params.itemId);
    const existing = req.db
      .prepare('SELECT id FROM wishlist_items WHERE id = ? AND wedding_id = ?')
      .get(itemId, wedding.id);
    if (!existing) throw notFoundError('That wishlist item no longer exists.');

    const verified = req.db
      .prepare("SELECT COUNT(*) AS c FROM contributions WHERE item_id = ? AND status = 'verified'")
      .get(itemId) as { c: number };

    if (verified.c > 0) {
      // Preserve the financial trail: archive instead of destroying receipts.
      req.db
        .prepare("UPDATE wishlist_items SET status = 'archived', visibility = 'private', updated_at = ? WHERE id = ?")
        .run(nowIso(), itemId);
      recordAudit(req.db, {
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'wishlist.item_archived',
        entityType: 'wishlist_item',
        entityId: itemId,
        metadata: { reason: 'has_verified_contributions' },
        ip: req.ip,
      });
      res.json({ ok: true, archived: true });
      return;
    }

    req.db.prepare('DELETE FROM wishlist_items WHERE id = ?').run(itemId);
    recordAudit(req.db, {
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'wishlist.item_deleted',
      entityType: 'wishlist_item',
      entityId: itemId,
      ip: req.ip,
    });
    res.json({ ok: true, archived: false });
  }),
);

/* ------------------------------------------------------------- contributions */

function contributionsFor(db: Db, weddingId: string, limit: number, offset: number, status?: string) {
  const where = status ? 'AND c.status = ?' : '';
  const params = status ? [weddingId, status] : [weddingId];

  const rows = db
    .prepare(
      `SELECT c.*, i.title AS item_title
       FROM contributions c
       JOIN wishlist_items i ON i.id = c.item_id
       WHERE c.wedding_id = ? ${where}
       ORDER BY c.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset) as (ContributionRow & { item_title: string })[];

  const total = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM contributions c WHERE c.wedding_id = ? ${where}`)
      .get(...params) as { c: number }
  ).c;

  const payments = new Map<string, PaymentRow>();
  if (rows.length > 0) {
    const ids = rows.map((row) => row.payment_id).filter((id): id is string => Boolean(id));
    if (ids.length > 0) {
      const placeholders = ids.map(() => '?').join(',');
      for (const payment of db
        .prepare(`SELECT * FROM payments WHERE id IN (${placeholders})`)
        .all(...ids) as PaymentRow[]) {
        payments.set(payment.id, payment);
      }
    }
  }

  return {
    contributions: rows.map((row) =>
      serializeContribution(row, {
        revealEmail: true,
        payment: row.payment_id ? payments.get(row.payment_id) ?? null : null,
      }),
    ),
    total,
  };
}

weddingsRouter.get(
  '/:weddingId/contributions',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const { page, limit, offset } = pagination(req.query as Record<string, unknown>);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const result = contributionsFor(req.db, wedding.id, limit, offset, status);
    res.json({ contributions: result.contributions, meta: pageMeta(result.total, page, limit) });
  }),
);

/* ------------------------------------------------------------------ guestbook */

weddingsRouter.get(
  '/:weddingId/messages',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const rows = req.db
      .prepare(
        `SELECT * FROM guest_messages WHERE wedding_id = ? ${status ? 'AND status = ?' : ''}
         ORDER BY created_at DESC`,
      )
      .all(...(status ? [wedding.id, status] : [wedding.id])) as GuestMessageRow[];
    res.json({ messages: rows.map(serializeMessage) });
  }),
);

weddingsRouter.patch(
  '/:weddingId/messages/:messageId',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const input = parse(moderateMessageSchema, req.body);
    const messageId = String(req.params.messageId);
    const existing = req.db
      .prepare('SELECT id FROM guest_messages WHERE id = ? AND wedding_id = ?')
      .get(messageId, wedding.id);
    if (!existing) throw notFoundError('That message no longer exists.');

    req.db
      .prepare('UPDATE guest_messages SET status = ?, moderated_at = ?, moderated_by = ? WHERE id = ?')
      .run(input.status, nowIso(), req.user!.id, messageId);

    recordAudit(req.db, {
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: `guestbook.message_${input.status}`,
      entityType: 'guest_message',
      entityId: messageId,
      ip: req.ip,
    });

    const row = req.db.prepare('SELECT * FROM guest_messages WHERE id = ?').get(messageId) as GuestMessageRow;
    res.json({ message: serializeMessage(row) });
  }),
);

weddingsRouter.delete(
  '/:weddingId/messages/:messageId',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const messageId = String(req.params.messageId);
    const result = req.db
      .prepare('DELETE FROM guest_messages WHERE id = ? AND wedding_id = ?')
      .run(messageId, wedding.id);
    if (result.changes === 0) throw notFoundError('That message no longer exists.');
    recordAudit(req.db, {
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'guestbook.message_deleted',
      entityType: 'guest_message',
      entityId: messageId,
      ip: req.ip,
    });
    res.json({ ok: true });
  }),
);

/* ------------------------------------------------------------- events + stats */

weddingsRouter.get(
  '/:weddingId/events',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const rows = req.db
      .prepare('SELECT * FROM wedding_events WHERE wedding_id = ? ORDER BY sort_order ASC, event_date ASC')
      .all(wedding.id) as WeddingEventRow[];
    res.json({ events: rows.map(serializeEvent) });
  }),
);

weddingsRouter.post(
  '/:weddingId/events',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const input = parse(weddingEventSchema, req.body);
    const id = newId('evt');
    const nextSort = (
      req.db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM wedding_events WHERE wedding_id = ?')
        .get(wedding.id) as { next: number }
    ).next;

    req.db.prepare(
      `INSERT INTO wedding_events (id, wedding_id, title, event_date, start_time, venue, address, dress_code, notes, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      wedding.id,
      input.title,
      input.eventDate ?? null,
      input.startTime ?? null,
      input.venue ?? null,
      input.address ?? null,
      input.dressCode ?? null,
      input.notes ?? null,
      nextSort,
      nowIso(),
    );

    recordAudit(req.db, {
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'wedding.event_created',
      entityType: 'wedding_event',
      entityId: id,
      ip: req.ip,
    });

    const row = req.db.prepare('SELECT * FROM wedding_events WHERE id = ?').get(id) as WeddingEventRow;
    res.status(201).json({ event: serializeEvent(row) });
  }),
);

weddingsRouter.delete(
  '/:weddingId/events/:eventId',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const result = req.db
      .prepare('DELETE FROM wedding_events WHERE id = ? AND wedding_id = ?')
      .run(String(req.params.eventId), wedding.id);
    if (result.changes === 0) throw notFoundError('That event no longer exists.');
    res.json({ ok: true });
  }),
);

weddingsRouter.get(
  '/:weddingId/analytics',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    res.json({ analytics: analyticsFor(req.db, wedding.id) });
  }),
);

weddingsRouter.get(
  '/:weddingId/overview',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const db = req.db;
    const { contributions } = contributionsFor(db, wedding.id, 6, 0);
    const pending = db
      .prepare("SELECT COUNT(*) AS c FROM guest_messages WHERE wedding_id = ? AND status = 'pending'")
      .get(wedding.id) as { c: number };
    const notifications = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 8')
      .all(req.user!.id) as {
      id: string;
      type: string;
      title: string;
      body: string | null;
      read_at: string | null;
      created_at: string;
    }[];

    res.json({
      wedding: serializeWedding(wedding),
      totals: weddingTotals(db, wedding.id),
      wishlist: listWishlist(db, wedding.id, true),
      recentContributions: contributions,
      pendingMessages: pending.c,
      notifications: notifications.map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        body: row.body,
        readAt: row.read_at,
        createdAt: row.created_at,
      })),
    });
  }),
);

// Guestbook submissions arrive from the public site; this route lets a signed-in
// couple preview a message body before approving it.
weddingsRouter.get(
  '/:weddingId/messages/:messageId',
  handler(async (req, res) => {
    const wedding = weddingFor(req);
    const row = req.db
      .prepare('SELECT * FROM guest_messages WHERE id = ? AND wedding_id = ?')
      .get(String(req.params.messageId), wedding.id) as GuestMessageRow | undefined;
    if (!row) throw notFoundError('That message no longer exists.');
    res.json({ message: { ...serializeMessage(row), guestEmail: row.guest_email } });
  }),
);

export { guestMessageSchema };
