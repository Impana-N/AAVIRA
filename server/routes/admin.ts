import { Router } from 'express';
import { z } from 'zod';
import type { PaymentRow } from '../db/types.js';
import { badRequest, conflict, handler, notFoundError, pageMeta, pagination, parse } from '../lib/http.js';
import { newId, nowIso } from '../lib/util.js';
import { recordAudit } from '../services/audit.js';
import { refundWithProvider } from '../services/payments.js';

export const adminRouter = Router();

const listQuery = z.object({
  page: z.union([z.string(), z.number()]).optional(),
  limit: z.union([z.string(), z.number()]).optional(),
  q: z.string().trim().max(120).optional(),
  status: z.string().trim().max(40).optional(),
});

adminRouter.get(
  '/stats',
  handler(async (req, res) => {
    const db = req.db;
    const one = (sql: string, ...args: unknown[]) => Number((db.prepare(sql).get(...args) as { c: number }).c ?? 0);

    const series = db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS date, COALESCE(SUM(amount), 0) AS amount, COUNT(*) AS count
         FROM contributions WHERE status = 'verified' AND created_at >= ?
         GROUP BY date ORDER BY date ASC`,
      )
      .all(daysAgo(29)) as { date: string; amount: number; count: number }[];

    const signups = db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS count
         FROM users WHERE created_at >= ? GROUP BY date ORDER BY date ASC`,
      )
      .all(daysAgo(29)) as { date: string; count: number }[];

    res.json({
      users: one('SELECT COUNT(*) AS c FROM users'),
      couples: one("SELECT COUNT(*) AS c FROM users WHERE role = 'couple'"),
      admins: one("SELECT COUNT(*) AS c FROM users WHERE role = 'admin'"),
      weddings: one('SELECT COUNT(*) AS c FROM weddings'),
      publicWeddings: one("SELECT COUNT(*) AS c FROM weddings WHERE visibility = 'public'"),
      wishes: one("SELECT COUNT(*) AS c FROM wishlist_items WHERE status != 'archived'"),
      contributions: one("SELECT COUNT(*) AS c FROM contributions WHERE status = 'verified'"),
      pendingContributions: one("SELECT COUNT(*) AS c FROM contributions WHERE status = 'pending'"),
      failedContributions: one("SELECT COUNT(*) AS c FROM contributions WHERE status = 'failed'"),
      refundedContributions: one("SELECT COUNT(*) AS c FROM contributions WHERE status = 'refunded'"),
      raised: one("SELECT COALESCE(SUM(amount), 0) AS c FROM contributions WHERE status = 'verified'"),
      pendingModeration: one("SELECT COUNT(*) AS c FROM guest_messages WHERE status = 'pending'"),
      reports: one("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'content.reported'"),
      openSupport: one("SELECT COUNT(*) AS c FROM support_tickets WHERE status != 'resolved'"),
      visits: one('SELECT COUNT(*) AS c FROM page_views'),
      webhookEvents: one('SELECT COUNT(*) AS c FROM webhook_events'),
      revenueSeries: series,
      signupSeries: signups,
      topWeddings: db
        .prepare(
          `SELECT w.id, w.slug, w.partner_one, w.partner_two, w.visibility,
                  COALESCE((SELECT SUM(amount) FROM contributions c WHERE c.wedding_id = w.id AND c.status = 'verified'), 0) AS raised,
                  (SELECT COUNT(*) FROM wishlist_items i WHERE i.wedding_id = w.id) AS wishes
           FROM weddings w
           ORDER BY raised DESC LIMIT 8`,
        )
        .all(),
    });
  }),
);

adminRouter.get(
  '/users',
  handler(async (req, res) => {
    const db = req.db;
    const { page, limit, offset } = pagination(req.query as Record<string, unknown>);
    const { q } = parse(listQuery, req.query);
    const search = q ? `%${q}%` : null;

    const where = search ? 'WHERE u.email LIKE ? OR u.full_name LIKE ?' : '';
    const args = search ? [search, search] : [];

    const total = Number(
      (db.prepare(`SELECT COUNT(*) AS c FROM users u ${where}`).get(...args) as { c: number }).c ?? 0,
    );

    const rows = db
      .prepare(
        `SELECT u.id, u.email, u.full_name, u.role, u.created_at, u.last_login_at,
                (SELECT COUNT(*) FROM weddings w WHERE w.owner_id = u.id) AS weddings
         FROM users u ${where}
         ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(...args, limit, offset);

    res.json({ users: rows, meta: pageMeta(total, page, limit) });
  }),
);

adminRouter.patch(
  '/users/:id',
  handler(async (req, res) => {
    const db = req.db;
    const input = parse(z.object({ role: z.enum(['couple', 'admin']) }), req.body);
    const target = db.prepare('SELECT id, email FROM users WHERE id = ?').get(String(req.params.id)) as
      | { id: string; email: string }
      | undefined;
    if (!target) throw notFoundError('That user does not exist.');
    if (target.id === req.user!.id && input.role !== 'admin') {
      throw conflict('You cannot remove your own administrator access.');
    }

    db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?').run(input.role, nowIso(), target.id);
    recordAudit(db, {
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'admin.user.role_changed',
      entityType: 'user',
      entityId: target.id,
      ip: req.ip,
      metadata: { role: input.role },
    });

    res.json({ ok: true });
  }),
);

adminRouter.get(
  '/weddings',
  handler(async (req, res) => {
    const db = req.db;
    const { page, limit, offset } = pagination(req.query as Record<string, unknown>);
    const { q } = parse(listQuery, req.query);
    const search = q ? `%${q}%` : null;
    const where = search ? 'WHERE w.partner_one LIKE ? OR w.partner_two LIKE ? OR w.slug LIKE ?' : '';
    const args = search ? [search, search, search] : [];

    const total = Number(
      (db.prepare(`SELECT COUNT(*) AS c FROM weddings w ${where}`).get(...args) as { c: number }).c ?? 0,
    );

    const rows = db
      .prepare(
        `SELECT w.id, w.slug, w.partner_one, w.partner_two, w.wedding_date, w.city, w.visibility, w.created_at,
                u.email AS owner_email,
                COALESCE((SELECT SUM(amount) FROM contributions c WHERE c.wedding_id = w.id AND c.status = 'verified'), 0) AS raised
         FROM weddings w JOIN users u ON u.id = w.owner_id
         ${where} ORDER BY w.created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(...args, limit, offset);

    res.json({ weddings: rows, meta: pageMeta(total, page, limit) });
  }),
);

adminRouter.patch(
  '/weddings/:id',
  handler(async (req, res) => {
    const db = req.db;
    const input = parse(z.object({ visibility: z.enum(['public', 'unlisted', 'private']) }), req.body);
    const wedding = db.prepare('SELECT id, slug FROM weddings WHERE id = ?').get(String(req.params.id)) as
      | { id: string; slug: string }
      | undefined;
    if (!wedding) throw notFoundError('That wedding does not exist.');

    db.prepare('UPDATE weddings SET visibility = ?, updated_at = ? WHERE id = ?').run(
      input.visibility,
      nowIso(),
      wedding.id,
    );
    recordAudit(db, {
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'admin.wedding.visibility_changed',
      entityType: 'wedding',
      entityId: wedding.id,
      ip: req.ip,
      metadata: { visibility: input.visibility, slug: wedding.slug },
    });

    res.json({ ok: true });
  }),
);

adminRouter.get(
  '/contributions',
  handler(async (req, res) => {
    const db = req.db;
    const { page, limit, offset } = pagination(req.query as Record<string, unknown>);
    const { status } = parse(listQuery, req.query);
    const where = status && status !== 'all' ? 'WHERE c.status = ?' : '';
    const args = status && status !== 'all' ? [status] : [];

    const total = Number(
      (db.prepare(`SELECT COUNT(*) AS c FROM contributions c ${where}`).get(...args) as { c: number }).c ?? 0,
    );

    const rows = db
      .prepare(
        `SELECT c.id, c.guest_name, c.guest_email, c.amount, c.status, c.receipt_code, c.created_at, c.verified_at,
                i.title AS item_title, w.slug, w.partner_one, w.partner_two,
                p.provider, p.status AS payment_status, p.provider_payment_id, p.refunded_amount
         FROM contributions c
         JOIN wishlist_items i ON i.id = c.item_id
         JOIN weddings w ON w.id = c.wedding_id
         LEFT JOIN payments p ON p.id = c.payment_id
         ${where} ORDER BY c.created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(...args, limit, offset);

    res.json({ contributions: rows, meta: pageMeta(total, page, limit) });
  }),
);

adminRouter.get(
  '/payments',
  handler(async (req, res) => {
    const db = req.db;
    const { page, limit, offset } = pagination(req.query as Record<string, unknown>);
    const { status } = parse(listQuery, req.query);
    const where = status && status !== 'all' ? 'WHERE p.status = ?' : '';
    const args = status && status !== 'all' ? [status] : [];

    const total = Number(
      (db.prepare(`SELECT COUNT(*) AS c FROM payments p ${where}`).get(...args) as { c: number }).c ?? 0,
    );

    const rows = db
      .prepare(
        `SELECT p.*, c.receipt_code, c.guest_name, w.slug
         FROM payments p
         LEFT JOIN contributions c ON c.id = p.contribution_id
         LEFT JOIN weddings w ON w.id = c.wedding_id
         ${where} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(...args, limit, offset);

    res.json({ payments: rows, meta: pageMeta(total, page, limit) });
  }),
);

adminRouter.post(
  '/contributions/:id/refund',
  handler(async (req, res) => {
    const db = req.db;
    const input = parse(
      z.object({
        amount: z.number().int().positive().optional(),
        reason: z.string().trim().max(300).optional(),
      }),
      req.body ?? {},
    );

    const contribution = db
      .prepare('SELECT * FROM contributions WHERE id = ?')
      .get(String(req.params.id)) as
      | { id: string; payment_id: string | null; amount: number; status: string; receipt_code: string }
      | undefined;
    if (!contribution) throw notFoundError('That contribution does not exist.');
    if (contribution.status !== 'verified') {
      throw badRequest('Only verified contributions can be refunded.');
    }
    if (!contribution.payment_id) throw badRequest('This contribution has no payment to refund.');

    const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(contribution.payment_id) as
      | PaymentRow
      | undefined;
    if (!payment) throw badRequest('This contribution has no payment to refund.');

    const refundable = payment.amount - payment.refunded_amount;
    if (refundable <= 0) throw conflict('This payment has already been fully refunded.');

    const amount = input.amount ?? refundable;
    if (amount > refundable) {
      throw badRequest(`At most ${refundable} paise can still be refunded on this payment.`);
    }

    const result = await refundWithProvider(payment, amount);
    if (!result.ok) {
      recordAudit(db, {
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'admin.refund.failed',
        entityType: 'payment',
        entityId: payment.id,
        ip: req.ip,
        metadata: { message: result.message },
      });
      throw badRequest(result.message);
    }

    const now = nowIso();
    db.transaction(() => {
      const refunded = payment.refunded_amount + amount;
      db.prepare("UPDATE payments SET refunded_amount = ?, status = ?, updated_at = ? WHERE id = ?").run(
        refunded,
        refunded >= payment.amount ? 'refunded' : 'captured',
        now,
        payment.id,
      );
      db.prepare(
        `INSERT INTO refunds (id, payment_id, amount, reason, status, provider_refund_id, created_at)
         VALUES (?, ?, ?, ?, 'processed', ?, ?)`,
      ).run(newId('rfd'), payment.id, amount, input.reason ?? 'administrator refund', result.providerRefundId, now);

      if (refunded >= payment.amount) {
        db.prepare("UPDATE contributions SET status = 'refunded' WHERE id = ?").run(contribution.id);
      }

      recordAudit(db, {
        actorId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'admin.refund.processed',
        entityType: 'contribution',
        entityId: contribution.id,
        ip: req.ip,
        metadata: { amount, receipt: contribution.receipt_code, provider: payment.provider },
      });
    })();

    res.json({ ok: true, amount, message: result.message, providerRefundId: result.providerRefundId });
  }),
);

adminRouter.get(
  '/moderation',
  handler(async (req, res) => {
    const db = req.db;
    const messages = db
      .prepare(
        `SELECT m.id, m.guest_name, m.message, m.status, m.created_at, m.is_anonymous,
                w.slug, w.partner_one, w.partner_two
         FROM guest_messages m JOIN weddings w ON w.id = m.wedding_id
         WHERE m.status != 'approved'
         ORDER BY m.created_at DESC LIMIT 60`,
      )
      .all();

    const reports = db
      .prepare(
        `SELECT a.id, a.entity_id, a.metadata, a.created_at,
                m.message, m.guest_name, m.status AS message_status, w.slug
         FROM audit_logs a
         LEFT JOIN guest_messages m ON m.id = a.entity_id
         LEFT JOIN weddings w ON w.id = m.wedding_id
         WHERE a.action = 'content.reported'
         ORDER BY a.created_at DESC LIMIT 60`,
      )
      .all();

    res.json({ messages, reports });
  }),
);

adminRouter.patch(
  '/messages/:id',
  handler(async (req, res) => {
    const db = req.db;
    const input = parse(z.object({ status: z.enum(['pending', 'approved', 'rejected']) }), req.body);
    const message = db.prepare('SELECT id FROM guest_messages WHERE id = ?').get(String(req.params.id)) as
      | { id: string }
      | undefined;
    if (!message) throw notFoundError('That message does not exist.');

    db.prepare('UPDATE guest_messages SET status = ?, moderated_at = ?, moderated_by = ? WHERE id = ?').run(
      input.status,
      nowIso(),
      req.user!.id,
      message.id,
    );
    recordAudit(db, {
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'admin.message.moderated',
      entityType: 'guest_message',
      entityId: message.id,
      ip: req.ip,
      metadata: { status: input.status },
    });

    res.json({ ok: true });
  }),
);

adminRouter.get(
  '/audit',
  handler(async (req, res) => {
    const db = req.db;
    const { page, limit, offset } = pagination(req.query as Record<string, unknown>, 30);
    const total = Number((db.prepare('SELECT COUNT(*) AS c FROM audit_logs').get() as { c: number }).c ?? 0);
    const rows = db
      .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?')
      .all(limit, offset);
    res.json({ logs: rows, meta: pageMeta(total, page, limit) });
  }),
);

adminRouter.get(
  '/support',
  handler(async (req, res) => {
    const db = req.db;
    const rows = db.prepare('SELECT * FROM support_tickets ORDER BY created_at DESC LIMIT 100').all();
    res.json({ tickets: rows });
  }),
);

adminRouter.patch(
  '/support/:id',
  handler(async (req, res) => {
    const db = req.db;
    const input = parse(z.object({ status: z.enum(['open', 'in_progress', 'resolved']) }), req.body);
    const ticket = db.prepare('SELECT id FROM support_tickets WHERE id = ?').get(String(req.params.id)) as
      | { id: string }
      | undefined;
    if (!ticket) throw notFoundError('That support request does not exist.');

    db.prepare('UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?').run(
      input.status,
      nowIso(),
      ticket.id,
    );
    recordAudit(db, {
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'admin.support.updated',
      entityType: 'support_ticket',
      entityId: ticket.id,
      ip: req.ip,
      metadata: { status: input.status },
    });

    res.json({ ok: true });
  }),
);

function daysAgo(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}
