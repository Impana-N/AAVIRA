import { Router } from 'express';
import { config, checkoutSecret, paymentMode } from '../config.js';
import type { Db } from '../db/index.js';
import type { GuestMessageRow, WeddingEventRow, WeddingRow } from '../db/types.js';
import { badRequest, handler, notFoundError, parse } from '../lib/http.js';
import { rateLimit } from '../lib/rate-limit.js';
import { randomToken, verifyCheckoutSignature } from '../lib/security.js';
import { newId, nowIso } from '../lib/util.js';
import { contributionCheckoutSchema, guestMessageSchema, paymentVerifySchema } from '../lib/validate.js';
import { recordAudit } from '../services/audit.js';
import {
  createContributionCheckout,
  receiptView,
  settleContributionPayment,
} from '../services/contributions.js';
import { simulateSandboxPayment } from '../services/payments.js';
import {
  listWishlist,
  serializeEvent,
  serializeMessage,
  serializeWedding,
  weddingTotals,
} from '../services/weddings.js';

export const publicRouter = Router();

function weddingBySlug(db: Db, slug: string): WeddingRow | undefined {
  return db.prepare('SELECT * FROM weddings WHERE slug = ?').get(slug) as WeddingRow | undefined;
}

function publicWedding(db: Db, slug: string): WeddingRow {
  const wedding = weddingBySlug(db, slug);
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

    res.json({
      wedding: serializeWedding(wedding),
      wishlist: listWishlist(db, wedding.id, isOwner),
      events: events.map(serializeEvent),
      messages: messages.map((row) => ({
        ...serializeMessage(row),
        guestName: row.is_anonymous ? 'A well-wisher' : row.guest_name,
      })),
      totals: weddingTotals(db, wedding.id),
      paymentMode: paymentMode(),
      isOwner,
    });
  }),
);

publicRouter.post(
  '/weddings/:slug/views',
  rateLimit({ windowMs: 60 * 1000, max: 120 }),
  handler(async (req, res) => {
    const db = req.db;
    const wedding = weddingBySlug(db, String(req.params.slug));
    if (!wedding) {
      res.status(204).end();
      return;
    }

    const visitor = `v_${randomToken(8)}`;
    db.prepare(
      'INSERT INTO page_views (id, wedding_id, visitor_key, referrer, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(
      newId('pvw'),
      wedding.id,
      visitor,
      typeof (req.body as { referrer?: unknown })?.referrer === 'string'
        ? String((req.body as { referrer: string }).referrer).slice(0, 300)
        : null,
      (req.get('user-agent') ?? '').slice(0, 200),
      nowIso(),
    );

    res.json({ tracked: true });
  }),
);

publicRouter.post(
  '/weddings/:slug/messages',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 8 }),
  handler(async (req, res) => {
    const db = req.db;
    const wedding = publicWedding(db, String(req.params.slug));
    const input = parse(guestMessageSchema, req.body);

    if (!wedding.show_guestbook) {
      throw badRequest('The guestbook is closed for this wedding.');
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
  rateLimit({ windowMs: 10 * 60 * 1000, max: 20 }),
  handler(async (req, res) => {
    const db = req.db;
    const wedding = publicWedding(db, String(req.params.slug));
    const input = parse(contributionCheckoutSchema, req.body);

    const item = db.prepare('SELECT * FROM wishlist_items WHERE id = ? AND wedding_id = ?').get(input.itemId, wedding.id);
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
      // Sandbox mode hands back a signed payload so the exact same verification
      // endpoint can be exercised without a live gateway account.
      sandboxPayment: checkout.order.provider === 'sandbox' ? simulateSandboxPayment(checkout.order.providerOrderId) : null,
    });
  }),
);

publicRouter.post(
  '/payments/verify',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 60 }),
  handler(async (req, res) => {
    const db = req.db;
    const input = parse(paymentVerifySchema, req.body);

    const contribution = db
      .prepare('SELECT * FROM contributions WHERE id = ?')
      .get(input.contributionId) as { id: string; status: string; receipt_code: string } | undefined;
    if (!contribution) throw notFoundError('That contribution could not be found.');

    if (contribution.status === 'verified') {
      res.json({ verified: true, alreadyVerified: true, receipt: receiptView(db, contribution.receipt_code) });
      return;
    }

    // Never trust the client: the signature must match our own secret.
    const valid = verifyCheckoutSignature({
      orderId: input.razorpayOrderId,
      paymentId: input.razorpayPaymentId,
      signature: input.razorpaySignature,
      secret: checkoutSecret(),
    });

    if (!valid) {
      recordAudit(db, {
        action: 'payment.signature_invalid',
        entityType: 'contribution',
        entityId: input.contributionId,
        ip: req.ip,
        metadata: { providerPaymentId: input.razorpayPaymentId },
      });
      res.status(400).json({
        error: { code: 'payment_not_verified', message: 'We could not verify that payment. No contribution was recorded.' },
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
  rateLimit({ windowMs: 10 * 60 * 1000, max: 60 }),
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

publicRouter.post(
  '/messages/:id/report',
  rateLimit({ windowMs: 10 * 60 * 1000, max: 10 }),
  handler(async (req, res) => {
    const db = req.db;
    const message = db.prepare('SELECT * FROM guest_messages WHERE id = ?').get(String(req.params.id)) as
      | GuestMessageRow
      | undefined;
    if (!message) throw notFoundError('That message no longer exists.');

    recordAudit(db, {
      action: 'content.reported',
      entityType: 'guest_message',
      entityId: message.id,
      ip: req.ip,
      metadata: { weddingId: message.wedding_id, reason: String((req.body as { reason?: string })?.reason ?? '').slice(0, 300) },
    });

    res.json({ ok: true, message: 'Thank you. Our team will review this message.' });
  }),
);

publicRouter.get(
  '/stats',
  handler(async (req, res) => {
    const db = req.db;
    const weddings = (db.prepare('SELECT COUNT(*) AS c FROM weddings').get() as { c: number }).c;
    const raised = (
      db.prepare("SELECT COALESCE(SUM(amount), 0) AS c FROM contributions WHERE status = 'verified'").get() as { c: number }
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
      appUrl: config.appUrl,
    });
  }),
);
