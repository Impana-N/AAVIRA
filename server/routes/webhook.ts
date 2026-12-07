import { Router, raw } from 'express';
import { webhookSecret } from '../config.js';
import type { PaymentRow } from '../db/types.js';
import { handler } from '../lib/http.js';
import { sha256, verifyWebhookSignature } from '../lib/security.js';
import { newId, nowIso } from '../lib/util.js';
import { recordAudit } from '../services/audit.js';
import { markPaymentFailed, settleContributionPayment } from '../services/contributions.js';

export const webhookRouter = Router();

interface RazorpayWebhookBody {
  id?: string;
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string; method?: string; status?: string; amount?: number } };
    order?: { entity?: { id?: string } };
    refund?: { entity?: { id?: string; payment_id?: string; amount?: number } };
  };
}

/**
 * Razorpay webhooks. Mounted before the JSON body parser because the HMAC is
 * computed over the exact raw bytes Razorpay signed.
 */
webhookRouter.post(
  '/razorpay',
  raw({ type: '*/*', limit: '1mb' }),
  handler(async (req, res) => {
    const db = req.db;
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    const signature = req.get('x-razorpay-signature') ?? '';
    const secret = webhookSecret();

    if (!secret) {
      res.status(503).json({ error: { code: 'webhook_not_configured', message: 'Webhook secret is not configured.' } });
      return;
    }

    if (!rawBody || !verifyWebhookSignature(rawBody, signature, secret)) {
      recordAudit(db, { action: 'webhook.signature_invalid', entityType: 'webhook', ip: req.ip });
      res.status(400).json({ error: { code: 'invalid_signature', message: 'Signature verification failed.' } });
      return;
    }

    let body: RazorpayWebhookBody;
    try {
      body = JSON.parse(rawBody) as RazorpayWebhookBody;
    } catch {
      res.status(400).json({ error: { code: 'bad_payload', message: 'Malformed webhook payload.' } });
      return;
    }

    const eventType = body.event ?? 'unknown';
    const eventId = req.get('x-razorpay-event-id') ?? body.id ?? sha256(rawBody);

    const seen = db.prepare('SELECT id FROM webhook_events WHERE event_id = ?').get(eventId);
    if (seen) {
      res.json({ ok: true, duplicate: true });
      return;
    }

    let outcome = 'ignored';

    const paymentEntity = body.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id ?? body.payload?.order?.entity?.id;

    const paymentRow = orderId
      ? (db.prepare('SELECT * FROM payments WHERE provider_order_id = ?').get(orderId) as PaymentRow | undefined)
      : undefined;

    if (paymentRow && (eventType === 'payment.captured' || eventType === 'order.paid')) {
      try {
        settleContributionPayment(db, {
          contributionId: paymentRow.contribution_id,
          providerPaymentId: paymentEntity?.id ?? `webhook_${eventId}`,
          providerOrderId: orderId,
          method: paymentEntity?.method ?? null,
          signatureVerified: true,
          raw: body,
        });
        outcome = 'contribution_verified';
      } catch (error) {
        outcome = `verify_failed:${(error as Error).message.slice(0, 120)}`;
      }
    } else if (paymentRow && eventType === 'payment.failed') {
      markPaymentFailed(db, paymentRow.contribution_id, 'gateway reported payment.failed');
      outcome = 'payment_failed';
    } else if (eventType.startsWith('refund.')) {
      const refundEntity = body.payload?.refund?.entity;
      const target = refundEntity?.payment_id
        ? (db.prepare('SELECT * FROM payments WHERE provider_payment_id = ?').get(refundEntity.payment_id) as
            | PaymentRow
            | undefined)
        : undefined;

      if (target) {
        const amount = Number(refundEntity?.amount ?? target.amount);
        const refunded = Math.min(target.amount, target.refunded_amount + amount);
        db.transaction(() => {
          db.prepare("UPDATE payments SET refunded_amount = ?, status = ?, updated_at = ? WHERE id = ?").run(
            refunded,
            refunded >= target.amount ? 'refunded' : 'captured',
            nowIso(),
            target.id,
          );
          db.prepare(
            `INSERT INTO refunds (id, payment_id, amount, reason, status, provider_refund_id, created_at)
             VALUES (?, ?, ?, 'gateway webhook', 'processed', ?, ?)`,
          ).run(newId('rfd'), target.id, amount, refundEntity?.id ?? null, nowIso());
          if (refunded >= target.amount) {
            db.prepare("UPDATE contributions SET status = 'refunded' WHERE id = ?").run(target.contribution_id);
          }
        })();
        outcome = 'refund_recorded';
      }
    }

    db.prepare(
      `INSERT INTO webhook_events (id, provider, event_id, event_type, payload, status, processed_at)
       VALUES (?, 'razorpay', ?, ?, ?, ?, ?)`,
    ).run(newId('whk'), eventId, eventType, rawBody.slice(0, 20000), outcome, nowIso());

    res.json({ ok: true, outcome });
  }),
);
