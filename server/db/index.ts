import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type Db = Database.Database;

/**
 * AAVIRA relational schema.
 * All monetary values are stored as integer paise (1 INR = 100 paise) to avoid
 * floating point drift. Timestamps are ISO-8601 UTC strings.
 */
const MIGRATIONS: { id: string; sql: string }[] = [
  {
    id: '001_initial_schema',
    sql: `
CREATE TABLE IF NOT EXISTS users (
  id                 TEXT PRIMARY KEY,
  email              TEXT NOT NULL UNIQUE,
  password_hash      TEXT NOT NULL,
  full_name          TEXT NOT NULL,
  role               TEXT NOT NULL DEFAULT 'couple' CHECK (role IN ('couple','admin')),
  phone              TEXT,
  avatar_url         TEXT,
  email_verified     INTEGER NOT NULL DEFAULT 0,
  notification_prefs TEXT NOT NULL DEFAULT '{"contributions":true,"guestbook":true,"weeklySummary":false}',
  last_login_at      TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token  TEXT NOT NULL,
  user_agent  TEXT,
  ip          TEXT,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS password_resets (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TEXT NOT NULL,
  used_at     TEXT,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS weddings (
  id                       TEXT PRIMARY KEY,
  slug                     TEXT NOT NULL UNIQUE,
  owner_id                 TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  partner_one              TEXT NOT NULL,
  partner_two              TEXT NOT NULL,
  wedding_date             TEXT,
  venue                    TEXT,
  city                     TEXT,
  country                  TEXT NOT NULL DEFAULT 'India',
  story                    TEXT,
  description              TEXT,
  cover_image_url          TEXT,
  theme                    TEXT NOT NULL DEFAULT 'ivory',
  visibility               TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','unlisted','private')),
  currency                 TEXT NOT NULL DEFAULT 'INR',
  allow_anonymous          INTEGER NOT NULL DEFAULT 1,
  show_contributor_names   INTEGER NOT NULL DEFAULT 1,
  show_guestbook           INTEGER NOT NULL DEFAULT 1,
  show_goal_amounts        INTEGER NOT NULL DEFAULT 1,
  thank_you_note           TEXT,
  created_at               TEXT NOT NULL,
  updated_at               TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_weddings_owner ON weddings(owner_id);

CREATE TABLE IF NOT EXISTS wedding_members (
  id          TEXT PRIMARY KEY,
  wedding_id  TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        TEXT NOT NULL DEFAULT 'partner' CHECK (role IN ('owner','partner')),
  created_at  TEXT NOT NULL,
  UNIQUE (wedding_id, user_id)
);

CREATE TABLE IF NOT EXISTS wishlist_items (
  id                  TEXT PRIMARY KEY,
  wedding_id          TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  description         TEXT,
  category            TEXT NOT NULL CHECK (category IN ('physical','experience','goal')),
  image_url           TEXT,
  target_amount       INTEGER NOT NULL CHECK (target_amount > 0),
  min_contribution    INTEGER NOT NULL DEFAULT 0,
  allow_overfunding   INTEGER NOT NULL DEFAULT 0,
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','archived')),
  visibility          TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','private')),
  sort_order          INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wishlist_wedding ON wishlist_items(wedding_id);

CREATE TABLE IF NOT EXISTS payments (
  id                  TEXT PRIMARY KEY,
  contribution_id     TEXT NOT NULL,
  provider            TEXT NOT NULL CHECK (provider IN ('razorpay','sandbox')),
  provider_order_id   TEXT NOT NULL UNIQUE,
  provider_payment_id TEXT UNIQUE,
  amount              INTEGER NOT NULL,
  currency            TEXT NOT NULL DEFAULT 'INR',
  status              TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created','authorized','captured','failed','refunded')),
  method              TEXT,
  signature_verified  INTEGER NOT NULL DEFAULT 0,
  refunded_amount     INTEGER NOT NULL DEFAULT 0,
  raw_payload         TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_contribution ON payments(contribution_id);

CREATE TABLE IF NOT EXISTS contributions (
  id              TEXT PRIMARY KEY,
  wedding_id      TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
  item_id         TEXT NOT NULL REFERENCES wishlist_items(id) ON DELETE CASCADE,
  payment_id      TEXT REFERENCES payments(id) ON DELETE SET NULL,
  guest_name      TEXT NOT NULL,
  guest_email     TEXT NOT NULL,
  message         TEXT,
  amount          INTEGER NOT NULL CHECK (amount > 0),
  currency        TEXT NOT NULL DEFAULT 'INR',
  is_anonymous    INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','failed','refunded')),
  receipt_code    TEXT NOT NULL UNIQUE,
  ip              TEXT,
  created_at      TEXT NOT NULL,
  verified_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_contrib_wedding ON contributions(wedding_id);
CREATE INDEX IF NOT EXISTS idx_contrib_item ON contributions(item_id);

CREATE TABLE IF NOT EXISTS refunds (
  id                 TEXT PRIMARY KEY,
  payment_id         TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  amount             INTEGER NOT NULL,
  reason             TEXT,
  status             TEXT NOT NULL DEFAULT 'processed' CHECK (status IN ('requested','processed','failed')),
  provider_refund_id TEXT,
  created_at         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id            TEXT PRIMARY KEY,
  provider      TEXT NOT NULL,
  event_id      TEXT NOT NULL UNIQUE,
  event_type    TEXT NOT NULL,
  payload       TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'processed',
  processed_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guest_messages (
  id            TEXT PRIMARY KEY,
  wedding_id    TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
  guest_name    TEXT NOT NULL,
  guest_email   TEXT,
  message       TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  is_anonymous  INTEGER NOT NULL DEFAULT 0,
  ip            TEXT,
  created_at    TEXT NOT NULL,
  moderated_at  TEXT,
  moderated_by  TEXT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_wedding ON guest_messages(wedding_id);

CREATE TABLE IF NOT EXISTS wedding_events (
  id          TEXT PRIMARY KEY,
  wedding_id  TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  event_date  TEXT,
  start_time  TEXT,
  venue       TEXT,
  address     TEXT,
  dress_code  TEXT,
  notes       TEXT,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media (
  id          TEXT PRIMARY KEY,
  wedding_id  TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL DEFAULT 'cover',
  url         TEXT NOT NULL,
  caption     TEXT,
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  wedding_id  TEXT REFERENCES weddings(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  title       TEXT NOT NULL,
  body        TEXT,
  read_at     TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id           TEXT PRIMARY KEY,
  actor_id     TEXT,
  actor_email  TEXT,
  action       TEXT NOT NULL,
  entity_type  TEXT NOT NULL,
  entity_id    TEXT,
  metadata     TEXT,
  ip           TEXT,
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);

CREATE TABLE IF NOT EXISTS page_views (
  id          TEXT PRIMARY KEY,
  wedding_id  TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
  visitor_key TEXT NOT NULL,
  referrer    TEXT,
  user_agent  TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_views_wedding ON page_views(wedding_id);
CREATE INDEX IF NOT EXISTS idx_views_visitor ON page_views(wedding_id, visitor_key, created_at);
`,
  },
  {
    id: '002_media_blobs_and_support',
    sql: `
CREATE TABLE IF NOT EXISTS media_blobs (
  id          TEXT PRIMARY KEY,
  mime        TEXT NOT NULL,
  bytes       BLOB NOT NULL,
  size        INTEGER NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id          TEXT PRIMARY KEY,
  user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL,
  subject     TEXT NOT NULL,
  message     TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved')),
  priority    TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_status ON support_tickets(status);
`,
  },
];

export function migrate(db: Db): void {
  db.exec('CREATE TABLE IF NOT EXISTS _migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  const applied = new Set(
    db.prepare('SELECT id FROM _migrations').all().map((row) => (row as { id: string }).id),
  );
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue;
    const run = db.transaction(() => {
      db.exec(migration.sql);
      db.prepare('INSERT INTO _migrations (id, applied_at) VALUES (?, ?)').run(
        migration.id,
        new Date().toISOString(),
      );
    });
    run();
  }
}

export function createDatabase(file: string): Db {
  if (file !== ':memory:') {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db);
  return db;
}

let singleton: Db | null = null;

export function getDb(): Db {
  if (!singleton) {
    singleton = createDatabase(
      process.env.DATABASE_FILE || path.join(process.cwd(), 'data', 'aavira.db'),
    );
  }
  return singleton;
}
