import type { Request } from "express";
import { db, type Orm } from "../../config/database";
import { pageMeta } from "../../utils/schemas";
import type { AuditQuery } from "./audit.validation";

export type AuditAction =
  "CREATE" | "UPDATE" | "DELETE" | "APPROVE" | "REJECT" | "CANCEL" | "LOGIN";

// Stored in a jsonb column, so values must already be JSON (convert Dates to ISO strings).
type AuditValues = Record<
  string,
  string | number | boolean | null | readonly string[]
>;

/** Who did it and from where; built once per request by the controller. */
export interface Actor {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export const clientFrom = (req: Request): Omit<Actor, "id"> => ({
  ipAddress: req.ip ?? null,
  userAgent: req.get("user-agent")?.slice(0, 500) ?? null,
});

// Routes calling this sit behind `authenticate`, so req.user is set.
export const actorFrom = (req: Request): Actor => ({
  id: req.user!.id,
  ...clientFrom(req),
});

/**
 * Records an admin action. Pass the transaction's models so the entry commits
 * or rolls back together with the change it describes.
 */
export async function audit(
  t: Orm,
  actor: Actor,
  entry: {
    action: AuditAction;
    entityType: string;
    entityId: string;
    before?: AuditValues;
    after?: AuditValues;
  },
) {
  await t.AuditLog.create({
    actorId: actor.id,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    changes:
      entry.before || entry.after
        ? { before: entry.before ?? null, after: entry.after ?? null }
        : null,
    ipAddress: actor.ipAddress,
    userAgent: actor.userAgent,
  });
}

export async function listAuditLogs(q: AuditQuery) {
  const filter = {
    ...(q.entityType && { entityType: q.entityType }),
    ...(q.entityId && { entityId: q.entityId }),
    ...(q.actorId && { actorId: q.actorId }),
    ...(q.action && { action: q.action }),
  };
  const [rows, { total }] = await Promise.all([
    db.orm.public.AuditLog.where(filter)
      .include("actor")
      .orderBy([(a) => a.createdAt.desc(), (a) => a.id.desc()])
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize)
      .all(),
    db.orm.public.AuditLog.where(filter).aggregate((a) => ({
      total: a.count(),
    })),
  ]);
  return {
    data: rows.map(({ actor, ...a }) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      entityId: a.entityId,
      changes: a.changes,
      actor: actor && { id: actor.id, email: actor.email },
      ipAddress: a.ipAddress,
      userAgent: a.userAgent,
      createdAt: a.createdAt,
    })),
    meta: pageMeta(q, total),
  };
}
