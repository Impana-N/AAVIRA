import type { Db } from '../db/index.js';
import type { ContributionRow, PaymentRow, WeddingRow, WishlistItemRow } from '../db/types.js';
import { conflict, notFoundError, badRequest } from '../lib/http.js';
import { randomToken } from '../lib/security.js';
import { newId, nowIso } from '../lib/util.js';
import type { ContributionCheckoutInput } from '../lib/validate.js';
import { recordAudit } from './audit.js';
import { sendEmail } from './email.js';
import { createProviderOrder, type ProviderOrder } from './payments.js';
import { formatInr, serializeWedding } from './weddings.js';

export function verifiedTotal(db: Db, itemId: string): number {
  const row = db
    .prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM contributions WHERE item_id = ? AND status = 'verified'")
    .get(itemId) as { total: number };
  return row.total;
}

export function receiptCode(): string {
  return `AAV-${randomToken(4).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}`;
}

export interface CheckoutResult {
  contributionId: string;
  receiptCode: string;
  amount: number;
  item: WishlistItemRow;
  order: ProviderOrder;
}

/**
 * Creates a pending contribution plus a gateway order. The contribution stays
 * pending until a signature-verified payment is settled.
 */
export async function createContributionCheckout(
  db: Db,
  params: {
    wedding: WeddingRow;
    item: WishlistItemRow;
    input: ContributionCheckoutInput;
    ip?: string | null;
  },
): Promise<CheckoutResult> {
  const { wedding, item, input } = params;

  if (item.status !== 'active') {
    throw badRequest('This wish is no longer accepting contributions.', 'item_closed');
  }
  if (item.visibility !== 'public') {
    throw badRequest('This wish is not open for contributions.', 'item_hidden');
  }

  const raised = verifiedTotal(db, item.id);
  const remaining = Math.max(item.target_amount - raised, 0);
  const floor = Math.max(item.min_contribution, 100);

  if (input.amount < floor) {
    throw badRequest(`The smallest contribution for this wish is ${formatInr(floor)}.`, 'amount_below_minimum');
  }

  if (!item.allow_overfunding && raised + input.amount > item.target_amount) {
    throw badRequest(
      remaining > 0
        ? `Only ${formatInr(remaining)} is left to complete this wish. Please adjust your amount.`
        : 'This wish is already fully funded. Thank you for the thought!',
      'amount_exceeds_remaining',
    );
  }

  const isAnonymous = Boolean(input.isAnonymous) || !input.guestEmail;
  if (!isAnonymous && !input.guestEmail) {
    throw badRequest('Please share an email address so we can send your receipt.', 'email_required');
  }

  const order = await createProviderOrder({
    amount: input.amount,
    receipt: receiptCode().replace(/-/g, '').slice(0, 40),
    notes: {
      weddingId: wedding.id,
      itemId: item.id,
      guestName: input.guestName,
    },
  });

  const contributionId = newId('con');
  const paymentId = newId('pay');
  const now = nowIso();
  const code = receiptCode();

  db.transaction(() => {
    db.prepare(
      `INSERT INTO contributions (
         id, wedding_id, item_id, payment_id, guest_name, guest_email, message, amount, currency,
         is_anonymous, status, receipt_code, ip, created_at
       ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
    ).run(
      contributionId,
      wedding.id,
      item.id,
      input.guestName,
      input.guestEmail ?? '',
      input.message ?? null,
      input.amount,
      wedding.currency,
      isAnonymous ? 1 : 0,
      code,
      params.ip ?? null,
      now,
    );

    db.prepare(
      `INSERT INTO payments (
         id, contribution_id, provider, provider_order_id, amount, currency, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'created', ?, ?)`,
    ).run(paymentId, contributionId, order.provider, order.providerOrderId, order.amount, order.currency, now, now);

    db.prepare('UPDATE contributions SET payment_id = ? WHERE id = ?').run(paymentId, contributionId);
  })();

  return { contributionId, receiptCode: code, amount: input.amount, item, order };
}

export interface SettleInput {
  contributionId: string;
  providerPaymentId: string;
  providerOrderId?: string;
  method?: string | null;
  signatureVerified: boolean;
  raw?: unknown;
}

export interface SettleResult {
  alreadyVerified: boolean;
  contribution: ContributionRow;
  item: WishlistItemRow;
  wedding: WeddingRow;
}

/**
 * Marks a contribution verified. Safe to call repeatedly (webhook retries,
 * client verify + webhook racing): the first call wins, later calls are no-ops.
 */
export function settleContributionPayment(db: Db, input: SettleInput): SettleResult {
  const run = db.transaction((): SettleResult => {
    const contribution = db
      .prepare('SELECT * FROM contributions WHERE id = ?')
      .get(input.contributionId) as ContributionRow | undefined;
    if (!contribution) throw notFoundError('That contribution could not be found.');

    const item = db
      .prepare('SELECT * FROM wishlist_items WHERE id = ?')
      .get(contribution.item_id) as WishlistItemRow | undefined;
    const wedding = db.prepare('SELECT * FROM weddings WHERE id = ?').get(contribution.wedding_id) as
      | WeddingRow
      | undefined;
    if (!item || !wedding) throw notFoundError('That contribution could not be found.');

    if (contribution.status === 'verified') {
      return { alreadyVerified: true, contribution, item, wedding };
    }

    const payment = contribution.payment_id
      ? (db.prepare('SELECT * FROM payments WHERE id = ?').get(contribution.payment_id) as PaymentRow | undefined)
      : undefined;
    if (!payment) throw badRequest('This contribution has no payment attached.', 'payment_missing');

    if (input.providerOrderId && payment.provider_order_id !== input.providerOrderId) {
      throw badRequest('The payment order does not match this contribution.', 'order_mismatch');
    }

    const duplicate = db
      .prepare('SELECT id FROM payments WHERE provider_payment_id = ?')
      .get(input.providerPaymentId) as { id: string } | undefined;
    if (duplicate && duplicate.id !== payment.id) {
      throw conflict('That gateway payment is already recorded against another contribution.', 'duplicate_payment');
    }

    // Re-check capacity inside the transaction so concurrent guests cannot overfund.
    const raised = verifiedTotal(db, item.id);
    if (!item.allow_overfunding && raised + contribution.amount > item.target_amount) {
      throw conflict('This wish was completed by another guest just now. Please contact the couple for a refund.', 'goal_reached');
    }

    const now = nowIso();
    db.prepare(
      `UPDATE payments
       SET status = 'captured', provider_payment_id = ?, method = ?, signature_verified = ?,
           raw_payload = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      input.providerPaymentId,
      input.method ?? null,
      input.signatureVerified ? 1 : 0,
      input.raw ? JSON.stringify(input.raw).slice(0, 20000) : null,
      now,
      payment.id,
    );

    db.prepare("UPDATE contributions SET status = 'verified', verified_at = ? WHERE id = ?").run(now, contribution.id);

    const newRaised = raised + contribution.amount;
    if (newRaised >= item.target_amount) {
      db.prepare("UPDATE wishlist_items SET status = 'completed', updated_at = ? WHERE id = ?").run(now, item.id);
    }

    const ownerId = wedding.owner_id;
    db.prepare(
      `INSERT INTO notifications (id, user_id, wedding_id, type, title, body, created_at)
       VALUES (?, ?, ?, 'contribution', ?, ?, ?)`,
    ).run(
      newId('ntf'),
      ownerId,
      wedding.id,
      `New contribution of ${formatInr(contribution.amount)}`,
      `${contribution.is_anonymous ? 'A well-wisher' : contribution.guest_name} contributed towards ${item.title}.`,
      now,
    );

    recordAudit(db, {
      actorEmail: contribution.guest_email || null,
      action: 'payment.verified',
      entityType: 'contribution',
      entityId: contribution.id,
      metadata: {
        amount: contribution.amount,
        provider: payment.provider,
        providerPaymentId: input.providerPaymentId,
      },
    });

    return {
      alreadyVerified: false,
      contribution: db.prepare('SELECT * FROM contributions WHERE id = ?').get(contribution.id) as ContributionRow,
      item: db.prepare('SELECT * FROM wishlist_items WHERE id = ?').get(item.id) as WishlistItemRow,
      wedding,
    };
  });

  const result = run();

  if (!result.alreadyVerified && result.contribution.guest_email) {
    void sendEmail({
      to: result.contribution.guest_email,
      subject: `Your AAVIRA contribution receipt ${result.contribution.receipt_code}`,
      html: `<p>Thank you, ${result.contribution.guest_name}.</p>
             <p>Your contribution of ${formatInr(result.contribution.amount)} towards <strong>${result.item.title}</strong> for ${result.wedding.partner_one} &amp; ${result.wedding.partner_two} is confirmed.</p>
             <p>Receipt: ${result.contribution.receipt_code}</p>
             <p>With love, AAVIRA</p>`,
    }).catch(() => undefined);
  }

  return result;
}

export function markPaymentFailed(db: Db, contributionId: string, reason: string): void {
  const contribution = db
    .prepare('SELECT * FROM contributions WHERE id = ?')
    .get(contributionId) as ContributionRow | undefined;
  if (!contribution || contribution.status === 'verified') return;

  const now = nowIso();
  db.transaction(() => {
    db.prepare("UPDATE contributions SET status = 'failed' WHERE id = ?").run(contributionId);
    if (contribution.payment_id) {
      db.prepare("UPDATE payments SET status = 'failed', updated_at = ? WHERE id = ?").run(now, contribution.payment_id);
    }
    recordAudit(db, {
      action: 'payment.failed',
      entityType: 'contribution',
      entityId: contributionId,
      metadata: { reason },
    });
  })();
}

export function receiptView(db: Db, code: string) {
  const row = db
    .prepare(
      `SELECT c.*, i.title AS item_title, w.partner_one, w.partner_two, w.slug
       FROM contributions c
       JOIN wishlist_items i ON i.id = c.item_id
       JOIN weddings w ON w.id = c.wedding_id
       WHERE c.receipt_code = ?`,
    )
    .get(code) as
    | (ContributionRow & {
        item_title: string;
        partner_one: string;
        partner_two: string;
        slug: string;
      })
    | undefined;

  if (!row) throw notFoundError('We could not find a receipt with that code.');

  const payment = row.payment_id
    ? (db.prepare('SELECT * FROM payments WHERE id = ?').get(row.payment_id) as PaymentRow | undefined)
    : undefined;

  return {
    receiptCode: row.receipt_code,
    status: row.status,
    amount: row.amount,
    currency: row.currency,
    itemTitle: row.item_title,
    couple: `${row.partner_one} & ${row.partner_two}`,
    weddingSlug: row.slug,
    contributor: row.is_anonymous ? 'A well-wisher' : row.guest_name,
    message: row.message,
    createdAt: row.created_at,
    verifiedAt: row.verified_at,
    payment: payment
      ? {
          provider: payment.provider,
          status: payment.status,
          reference: payment.provider_payment_id,
          method: payment.method,
          signatureVerified: Boolean(payment.signature_verified),
        }
      : null,
  };
}

export function serializeCheckoutContext(wedding: WeddingRow) {
  return serializeWedding(wedding);
}
