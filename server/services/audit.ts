import type { Db } from '../db/index.js';
import type { AuditLogRow } from '../db/types.js';
import { newId, nowIso } from '../lib/util.js';

export interface AuditInput {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

/** Append-only audit trail for privileged and money-moving actions. */
export function recordAudit(db: Db, input: AuditInput): void {
  db.prepare(
    `INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, metadata, ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    newId('aud'),
    input.actorId ?? null,
    input.actorEmail ?? null,
    input.action,
    input.entityType,
    input.entityId ?? null,
    input.metadata ? JSON.stringify(input.metadata) : null,
    input.ip ?? null,
    nowIso(),
  );
}

export function listAuditLogs(db: Db, limit = 50, offset = 0): AuditLogRow[] {
  return db
    .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?')
    .all(limit, offset) as AuditLogRow[];
}

export function countAuditLogs(db: Db): number {
  const row = db.prepare('SELECT COUNT(*) AS c FROM audit_logs').get() as { c: number };
  return row.c;
}
