import { Router } from 'express';
import {
  createSession,
  destroySession,
  publicUser,
  requireAuth,
  touchLogin,
} from '../auth/session.js';
import { config } from '../config.js';
import type { UserRow } from '../db/types.js';
import { conflict, handler, parse, unauthorized } from '../lib/http.js';
import { rateLimit } from '../lib/rate-limit.js';
import { hashPassword, randomToken, sha256, verifyPassword } from '../lib/security.js';
import { newId, nowIso } from '../lib/util.js';
import {
  changePasswordSchema,
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  profileUpdateSchema,
  registerSchema,
} from '../lib/validate.js';
import { recordAudit } from '../services/audit.js';
import { sendEmail } from '../services/email.js';
import { serializeWedding, uniqueSlug } from '../services/weddings.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: 'Too many sign-in attempts. Please wait a few minutes and try again.',
  key: (req) => `${req.ip ?? 'ip'}:${String((req.body as { email?: string })?.email ?? '').toLowerCase()}`,
});

authRouter.post(
  '/register',
  rateLimit({ windowMs: 60 * 60 * 1000, max: 30 }),
  handler(async (req, res) => {
    const input = parse(registerSchema, req.body);
    const email = input.email.toLowerCase();
    const db = req.db;

    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      throw conflict('An account already exists for that email address. Try signing in instead.');
    }

    const now = nowIso();
    const userId = newId('usr');
    const passwordHash = hashPassword(input.password);

    let weddingId: string | null = null;

    db.transaction(() => {
      db.prepare(
        `INSERT INTO users (id, email, password_hash, full_name, role, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'couple', ?, ?)`,
      ).run(userId, email, passwordHash, input.fullName, now, now);

      if (input.partnerName) {
        weddingId = newId('wed');
        const slug = uniqueSlug(db, `${input.fullName}-and-${input.partnerName}`);
        db.prepare(
          `INSERT INTO weddings (id, slug, owner_id, partner_one, partner_two, wedding_date, country, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'India', ?, ?)`,
        ).run(
          weddingId,
          slug,
          userId,
          input.fullName,
          input.partnerName,
          input.weddingDate ?? null,
          now,
          now,
        );
        db.prepare(
          `INSERT INTO wedding_members (id, wedding_id, user_id, role, created_at)
           VALUES (?, ?, ?, 'owner', ?)`,
        ).run(newId('mem'), weddingId, userId, now);
      }
    })();

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow;
    createSession(db, userId, req, res);
    touchLogin(db, userId);
    recordAudit(db, {
      actorId: userId,
      actorEmail: email,
      action: 'auth.register',
      entityType: 'user',
      entityId: userId,
      ip: req.ip,
    });

    const wedding = weddingId
      ? (db.prepare('SELECT * FROM weddings WHERE id = ?').get(weddingId) as Parameters<typeof serializeWedding>[0])
      : null;

    res.status(201).json({
      user: publicUser(user),
      wedding: wedding ? serializeWedding(wedding) : null,
    });
  }),
);

authRouter.post(
  '/login',
  authLimiter,
  handler(async (req, res) => {
    const input = parse(loginSchema, req.body);
    const db = req.db;
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(input.email.toLowerCase()) as
      | UserRow
      | undefined;

    if (!user || !verifyPassword(input.password, user.password_hash)) {
      recordAudit(db, {
        actorEmail: input.email.toLowerCase(),
        action: 'auth.login_failed',
        entityType: 'user',
        ip: req.ip,
      });
      throw unauthorized('That email and password combination does not match our records.');
    }

    createSession(db, user.id, req, res);
    touchLogin(db, user.id);
    recordAudit(db, {
      actorId: user.id,
      actorEmail: user.email,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      ip: req.ip,
    });

    res.json({ user: publicUser(user) });
  }),
);

authRouter.post(
  '/logout',
  handler(async (req, res) => {
    if (req.user) {
      recordAudit(req.db, {
        actorId: req.user.id,
        actorEmail: req.user.email,
        action: 'auth.logout',
        entityType: 'user',
        entityId: req.user.id,
        ip: req.ip,
      });
    }
    destroySession(req.db, req, res);
    res.json({ ok: true });
  }),
);

authRouter.get(
  '/me',
  handler(async (req, res) => {
    res.json({
      user: req.user ? publicUser(req.user) : null,
      csrfToken: req.cookies?.[config.session.csrfCookie] ?? null,
    });
  }),
);

authRouter.patch(
  '/me',
  requireAuth,
  handler(async (req, res) => {
    const input = parse(profileUpdateSchema, req.body);
    const user = req.user!;
    const db = req.db;

    const prefs = { ...publicUser(user).notificationPrefs, ...(input.notificationPrefs ?? {}) };

    db.prepare(
      `UPDATE users SET full_name = ?, phone = ?, avatar_url = ?, notification_prefs = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      input.fullName ?? user.full_name,
      input.phone ?? user.phone,
      input.avatarUrl ?? user.avatar_url,
      JSON.stringify(prefs),
      nowIso(),
      user.id,
    );

    recordAudit(db, {
      actorId: user.id,
      actorEmail: user.email,
      action: 'user.profile_updated',
      entityType: 'user',
      entityId: user.id,
      ip: req.ip,
    });

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;
    res.json({ user: publicUser(updated) });
  }),
);

authRouter.post(
  '/me/password',
  requireAuth,
  authLimiter,
  handler(async (req, res) => {
    const input = parse(changePasswordSchema, req.body);
    const user = req.user!;
    const db = req.db;

    if (!verifyPassword(input.currentPassword, user.password_hash)) {
      throw unauthorized('Your current password is incorrect.');
    }

    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
      hashPassword(input.newPassword),
      nowIso(),
      user.id,
    );
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(user.id, req.session?.id ?? '');

    recordAudit(db, {
      actorId: user.id,
      actorEmail: user.email,
      action: 'user.password_changed',
      entityType: 'user',
      entityId: user.id,
      ip: req.ip,
    });

    res.json({ ok: true });
  }),
);

authRouter.post(
  '/password-reset/request',
  rateLimit({ windowMs: 60 * 60 * 1000, max: 6 }),
  handler(async (req, res) => {
    const input = parse(passwordResetRequestSchema, req.body);
    const db = req.db;
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(input.email.toLowerCase()) as
      | UserRow
      | undefined;

    let resetUrl: string | null = null;
    let emailDelivered = false;

    if (user) {
      const token = randomToken(32);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      db.prepare(
        `INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      ).run(newId('rst'), user.id, sha256(token), expiresAt, nowIso());

      resetUrl = `${config.appUrl}/reset-password?token=${token}`;
      const result = await sendEmail({
        to: user.email,
        subject: 'Reset your AAVIRA password',
        html: `<p>Hello ${user.full_name},</p><p>Use the secure link below to choose a new password. It expires in one hour.</p><p><a href="${resetUrl}">Reset password</a></p>`,
      });
      emailDelivered = result.delivered;

      recordAudit(db, {
        actorId: user.id,
        actorEmail: user.email,
        action: 'auth.password_reset_requested',
        entityType: 'user',
        entityId: user.id,
        ip: req.ip,
      });
    }

    // Always the same response shape so account existence is not leaked.
    res.json({
      sent: true,
      emailDelivered,
      resetUrl: emailDelivered ? null : resetUrl,
      message: emailDelivered
        ? 'Check your inbox for the reset link.'
        : 'Email delivery is not configured on this deployment, so the secure link is shown here instead.',
    });
  }),
);

authRouter.post(
  '/password-reset/confirm',
  rateLimit({ windowMs: 60 * 60 * 1000, max: 20 }),
  handler(async (req, res) => {
    const input = parse(passwordResetConfirmSchema, req.body);
    const db = req.db;
    const record = db
      .prepare('SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL')
      .get(sha256(input.token)) as
      | { id: string; user_id: string; expires_at: string }
      | undefined;

    if (!record || new Date(record.expires_at).getTime() < Date.now()) {
      throw unauthorized('That reset link is invalid or has expired. Please request a new one.');
    }

    db.transaction(() => {
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        hashPassword(input.password),
        nowIso(),
        record.user_id,
      );
      db.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').run(nowIso(), record.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(record.user_id);
    })();

    recordAudit(db, {
      actorId: record.user_id,
      action: 'auth.password_reset_completed',
      entityType: 'user',
      entityId: record.user_id,
      ip: req.ip,
    });

    res.json({ ok: true, message: 'Your password has been updated. Please sign in.' });
  }),
);
