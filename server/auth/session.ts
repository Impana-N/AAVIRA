import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import type { Db } from '../db/index.js';
import type { SessionRow, UserRow } from '../db/types.js';
import { HttpError, forbidden, unauthorized } from '../lib/http.js';
import { randomToken, sha256 } from '../lib/security.js';
import { nowIso } from '../lib/util.js';

function cookieOptions(maxAgeMs: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: config.isProd,
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function createSession(
  db: Db,
  userId: string,
  req: Request,
  res: Response,
): { token: string; csrfToken: string } {
  const token = randomToken(32);
  const csrfToken = randomToken(16);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + config.session.ttlMs);

  db.prepare(
    `INSERT INTO sessions (id, user_id, csrf_token, user_agent, ip, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    sha256(token),
    userId,
    csrfToken,
    (req.get('user-agent') ?? '').slice(0, 250),
    req.ip ?? null,
    now.toISOString(),
    expiresAt.toISOString(),
  );

  res.cookie(config.session.cookie, token, cookieOptions(config.session.ttlMs));
  res.cookie(config.session.csrfCookie, csrfToken, {
    ...cookieOptions(config.session.ttlMs),
    httpOnly: false,
  });

  return { token, csrfToken };
}

export function destroySession(db: Db, req: Request, res: Response): void {
  const token = req.cookies?.[config.session.cookie];
  if (token) db.prepare('DELETE FROM sessions WHERE id = ?').run(sha256(token));
  res.clearCookie(config.session.cookie, { path: '/' });
}

/** Attach the current user/session to the request when a valid cookie is present. */
export function attachSession(db: Db) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token = req.cookies?.[config.session.cookie];
    if (!token) {
      next();
      return;
    }
    const session = db
      .prepare('SELECT * FROM sessions WHERE id = ?')
      .get(sha256(token)) as SessionRow | undefined;

    if (!session) {
      next();
      return;
    }
    if (new Date(session.expires_at).getTime() < Date.now()) {
      db.prepare('DELETE FROM sessions WHERE id = ?').run(session.id);
      next();
      return;
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id) as UserRow | undefined;
    if (user) {
      req.user = user;
      req.session = session;
    }
    next();
  };
}

/** Double-submit CSRF token: cookie value must match the request header. */
export function csrfProtection() {
  return (req: Request, res: Response, next: NextFunction): void => {
    let token = req.cookies?.[config.session.csrfCookie] as string | undefined;
    if (!token) {
      token = randomToken(16);
      res.cookie(config.session.csrfCookie, token, {
        httpOnly: false,
        sameSite: 'lax',
        secure: config.isProd,
        path: '/',
        maxAge: config.session.ttlMs,
      });
    }

    const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
    if (mutating) {
      const provided = req.get('x-csrf-token') ?? '';
      if (!provided || provided !== token) {
        next(
          new HttpError(
            403,
            'Your security token expired. Please refresh the page and try again.',
            'csrf_failed',
          ),
        );
        return;
      }
    }
    next();
  };
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(unauthorized());
    return;
  }
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(unauthorized());
    return;
  }
  if (req.user.role !== 'admin') {
    next(forbidden('Administrator access is required.'));
    return;
  }
  next();
}

export function publicUser(user: UserRow) {
  let prefs: Record<string, boolean> = {};
  try {
    prefs = JSON.parse(user.notification_prefs) as Record<string, boolean>;
  } catch {
    prefs = {};
  }
  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    phone: user.phone,
    avatarUrl: user.avatar_url,
    emailVerified: Boolean(user.email_verified),
    notificationPrefs: {
      contributions: prefs.contributions ?? true,
      guestbook: prefs.guestbook ?? true,
      weeklySummary: prefs.weeklySummary ?? false,
    },
    createdAt: user.created_at,
    lastLoginAt: user.last_login_at,
  };
}

export function touchLogin(db: Db, userId: string): void {
  db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(
    nowIso(),
    nowIso(),
    userId,
  );
}
