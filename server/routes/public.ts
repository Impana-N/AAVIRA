import { Router } from 'express';
import { config, paymentMode } from '../config.js';
import type { GuestMessageRow, WeddingEventRow, WeddingRow } from '../db/types.js';
import { badRequest, conflict, handler, notFoundError, parse } from '../lib/http.js';
import { rateLimit } from '../lib/rate-limit.js';
import { randomToken } from '../lib/security.js';
import { newId, nowIso } from '../lib/util.js';
import {
  contributionCheckoutSchema,
  guestMessageSchema,
  paymentVerifySchema,
} from '../lib/validate.js';
import {
  createContributionCheckout,
  receiptView,
  settleContributionPayment,
} from '../services/contributions.js';
import { recordAudit } from '../services/audit.js';
import { simulateSandboxPayment } from '../services/payments.js';
import {
  findWeddingBySlug,
  listWishlist,
  serializeEvent,
  serializeMessage,
  serializeWedding,
  weddingTotals,
} from '../services/weddings.js';

export const publicRouter = Router();

function publicWedding(db: Parameters<typeof findWeddingBySlug>[0], slug: string): WeddingRow {
  const wedding = findWeddingBySlug(db, slug);
  if (!wedding || wedding.visibility === 'private') {
    throw notFoundError('We could not find that wedding page. It may have been made private.');
  }
  return wedding;
}

publicRouter.get(
  '/weddings/:slug',
  handler(async (req, res) => {
    const db = req.db;
    const wedding = publicWedding(db, String(req.params.slug));
    const isOwner = req.user?.id === wedding.owner_id;

    const events = db
      .prepare('SELECT * FROM wedding_events WHERE wedding_id = ? ORDER BY sort_order ASC, event_date ASC')
      .all(wedding.id) as WeddingEventRow[];

    const messages = wedding.show_guestbook
      ? (db
          .prepare(
            "SELECT * FROM guest_messages WHERE wedding_id = ? AND status = 'approved' ORDER BY created_at DESC LIMIT 40",
          )
          .all(wedding.id) as GuestMessageRow[])
      : [];

    const contributors = db
      .prepare(
        `SELECT COUNT(DISTINCT LOWER(guest_email)) AS c FROM contributions
         WHERE wedding_id = ? AND status = 'verified' AND is_anonymous = 0`,
      )
      .get(wedding.id) as { c: number };

    res.json({
      wedding: serializeWedding(wedding),
      wishlist: listWishlist(db, wedding.id, false),
      events: events.map(serializeEvent),
      messages: messages.map((row) => ({
        ...serializeMessage(row),
        guestName: row.is_anonymous ? 'A well-wisher' : row.guest_name,
      })),
      totals: {
        ...weddingTotals(db, wedding.id),
        contributors: contributors.c,
      },
      paymentMode: paymentMode(),
      isOwner,
      currency: wedding.currency,
    });
  }),
);

publicRouter.post(
  '/weddings/:slug/views',
  rateLimit({ windowMs: 60 * 1000, max: 120 }),
  handler(async (req, res) => {
    const db = req.db;
    const wedding = findWeddingBySlug(db, String(req.params.slug));
    if (!wedding) {
      res.status(204).end();
      return;
    }

    const visitor = req.cookies?.[config.session.csrfCookie]
      ? `s_${req.cookies[config.session.csrfCookie].slice(0, 24)}`
      : `a_${randomToken(8)}`;
    const recent = db
      .prepare(
        "SELECT id FROM page_views WHERE wedding_id = ? AND visitor_key = ? AND created_at > datetime('now', '-30 minutes')",
      )
      .get(wedding.id, visitor);

    if (!recent) {
      db.prepare(
        'INSERT INTO page_views (id, wedding_id, visitor_key, referrer, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(
        newId('pvw'),
        wedding.id,
        visitor,
        typeof req.body?.referrer === 'string' ? req.body.referrer.slice(0, 300) : null,
        (req.get('user-agent') ?? '').slice(0, 200),
        nowIso(),
      );
    }

    res.json({ tracked: !recent });
  }),
);

publicRouter.post(
  '/weddings/:slug/messages',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 8, message: 'Please wait a moment before posting another wish.' }),
  handler(async (req, res) => {
    const db = req.db;
    const wedding = publicWedding(db, String(req.params.slug));
    const input = parse(guestMessageSchema, req.body);

    if (!wedding.show_guestbook) {
      throw badRequest('The guestbook is closed for this wedding.', 'guestbook_closed');
    }

    const id = newId('msg');
    db.prepare(
      `INSERT INTO guest_messages (id, wedding_id, guest_name, guest_email, message, status, is_anonymous, ip, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    ).run(
      id,
      wedding.id,
      input.isAnonymous ? 'A well-wisher' : input.guestName,
      input.guestEmail ?? null,
      input.message,
      input.isAnonymous ? 1 : 0,
      req.ip ?? null,
      nowIso(),
    );

    db.prepare(
      `INSERT INTO notifications (id, user_id, wedding_id, type, title, body, created_at)
       VALUES (?, ?, ?, 'guestbook', 'New guestbook wish awaiting review', ?, ?)`,
    ).run(
      newId('ntf'),
      wedding.owner_id,
      wedding.id,
      `${input.isAnonymous ? 'A well-wisher' : input.guestName} left a wish on your page.`,
      nowIso(),
    );

    res.status(201).json({
      ok: true,
      message: 'Thank you. Your wish has been sent to the couple for approval.',
    });
  }),
);

publicRouter.post(
  '/weddings/:slug/contributions',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 20, message: 'Too many attempts. Please try again shortly.' }),
  handler(async (req, res) => {
    const db = req.db;
    const wedding = publicWedding(db, String(req.params.slug));
    const input = parse(contributionCheckoutSchema, req.body);

    const item = db
      .prepare('SELECT * FROM wishlist_items WHERE id = ? AND wedding_id = ?')
      .get(input.itemId, wedding.id);
    if (!item) throw notFoundError('That wish is not part of this wedding.');

    const checkout = await createContributionCheckout(db, {
      wedding,
      item: item as Parameters<typeof createContributionCheckout>[1]['item'],
      input,
      ip: req.ip,
    });

    res.status(201).json({
      contributionId: checkout.contributionId,
      receiptCode: checkout.receiptCode,
      amount: checkout.amount,
      itemTitle: checkout.item.title,
      order: {
        provider: checkout.order.provider,
        orderId: checkout.order.providerOrderId,
        amount: checkout.order.amount,
        currency: checkout.order.currency,
        keyId: checkout.order.keyId,
      },
      // Sandbox mode returns a signed payload so the same verification endpoint
      // can be exercised without a live gateway account.
      sandboxPayment:
        checkout.order.provider === 'sandbox' ? simulateSandboxPayment(checkout.order.providerOrderId) : null,
    });
  }),
);

publicRouter.post(
  '/payments/verify',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 40 }),
  handler(async (req, res) => {
    const db = req.db;
    const input = parse(paymentVerifySchema, req.body);

    const contribution = db
      .prepare('SELECT * FROM contributions WHERE id = ?')
      .get(input.contributionId) as { id: string; status: string } | undefined;
    if (!contribution) throw notFoundError('That contribution could not be found.');

    if (contribution.status === 'verified') {
      const existing = db
        .prepare('SELECT receipt_code FROM contributions WHERE id = ?')
        .get(input.contributionId) as { receipt_code: string };
      res.json({ verified: true, alreadyVerified: true, receipt: receiptView(db, existing.receipt_code) });
      return;
    }

    // Never trust the client: the signature must match our own secret.
    const { verifyCheckoutSignature } = await import('../lib/security.js');
    const valid = verifyCheckoutSignature(
      input.razorpayOrderId,
      input.razorpayPaymentId,
      input.razorpaySignature,
    );

    if (!valid) {
      recordAudit(db, {
        action: 'payment.signature_invalid',
        entityType: 'contribution',
        entityId: input.contributionId,
        ip: req.ip,
        metadata: { providerPaymentId: input.razorpayPaymentId },
      });
      res.status(400).json({
        error: 'payment_not_verified',
        message: 'We could not verify that payment. No contribution has been recorded.',
      });
      return;
    }

    const result = settleContributionPayment(db, {
      contributionId: input.contributionId,
      providerPaymentId: input.razorpayPaymentId,
      providerOrderId: input.razorpayOrderId,
      signatureVerified: true,
    });

    res.json({
      verified: true,
      alreadyVerified: result.alreadyVerified,
      receipt: receiptView(db, result.contribution.receipt_code),
      itemStatus: result.item.status,
    });
  }),
);

publicRouter.post(
  '/payments/sandbox/complete',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 40 }),
  handler(async (req, res) => {
    const orderId = String((req.body as { orderId?: string })?.orderId ?? '');
    if (!orderId) throw badRequest('An order reference is required.');
    const payment = simulateSandboxPayment(orderId);
    res.json({
      orderId,
      paymentId: payment.paymentId,
      signature: payment.signature,
      method: payment.method,
      note: 'Sandbox gateway simulation. No real money moves.',
    });
  }),
);

publicRouter.get(
  '/receipts/:code',
  handler(async (req, res) => {
    res.json({ receipt: receiptView(req.db, String(req.params.code).toUpperCase()) });
  }),
);

publicRouter.get(
  '/stats',
  handler(async (req, res) => {
    const db = req.db;
    const weddings = (db.prepare('SELECT COUNT(*) AS c FROM weddings').get() as { c: number }).c;
    const raised = (
      db.prepare("SELECT COALESCE(SUM(amount), 0) AS c FROM contributions WHERE status = 'verified'").get() as {
        c: number;
      }
    ).c;
    const contributions = (
      db.prepare("SELECT COUNT(*) AS c FROM contributions WHERE status = 'verified'").get() as { c: number }
    ).c;
    const wishes = (
      db.prepare("SELECT COUNT(*) AS c FROM wishlist_items WHERE status != 'archived'").get() as { c: number }
    ).c;

    res.json({
      weddings,
      contributions,
      wishes,
      raised,
      paymentMode: paymentMode(),
      currency: 'INR',
    });
  }),
);

export { conflict };
