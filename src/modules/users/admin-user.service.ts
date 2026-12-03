import { and, or } from "@prisma/orm-postgres/orm-client";
import { db, type Orm } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import { likeContains } from "../../utils/like";
import { pageMeta } from "../../utils/schemas";
import { audit, type Actor } from "../audit/audit.service";
import { isRoleName, ROLES, type AuthUser } from "../auth/auth.types";
import { BLOCKING_STATUSES } from "../bookings/booking.types";
import { accountChangeError } from "./admin-user.rules";
import type {
  AdminUserQuery,
  UserAdminInput,
  UserStatusInput,
} from "./admin-user.validation";

const withDetails = (t: Orm) =>
  t.User.where((u) => u.deletedAt.isNull())
    .include("profile")
    .include("userRoles", (userRoles) => userRoles.include("role"));

type UserRow = NonNullable<
  Awaited<ReturnType<ReturnType<typeof withDetails>["first"]>>
>;

// Only what the user list shows; address and date of birth stay private.
const toSummary = (u: UserRow) => ({
  id: u.id,
  email: u.email,
  status: u.status,
  roles: u.userRoles.map((ur): string => ur.role!.name).filter(isRoleName),
  firstName: u.profile?.firstName ?? null,
  lastName: u.profile?.lastName ?? null,
  phone: u.profile?.phone ?? null,
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt,
});

export async function listUsers(q: AdminUserQuery) {
  let query = withDetails(db.orm.public);
  if (q.status) query = query.where({ status: q.status });
  if (q.role)
    query = query.where((u) =>
      u.userRoles.some((ur) => ur.role.some((r) => r.name.eq(q.role!))),
    );
  if (q.q) {
    const pattern = likeContains(q.q);
    query = query.where((u) =>
      or(
        u.email.ilike(pattern),
        u.profile.some((p) =>
          or(p.firstName.ilike(pattern), p.lastName.ilike(pattern)),
        ),
      ),
    );
  }

  const [rows, { total }] = await Promise.all([
    query
      .orderBy([(u) => u.createdAt.desc(), (u) => u.id.desc()])
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize)
      .all(),
    query.aggregate((a) => ({ total: a.count() })),
  ]);
  return { data: rows.map(toSummary), meta: pageMeta(q, total) };
}

async function findSummary(t: Orm, id: string) {
  const user = await withDetails(t).where({ id }).first();
  if (!user) throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  return toSummary(user);
}

// Locks the user and applies the rules shared by every account change.
async function loadChangeable(t: Orm, actor: AuthUser, id: string) {
  await t.User.where({ id }).forUpdate().first();
  const user = await findSummary(t, id);
  const refused = accountChangeError(actor, user);
  if (refused) throw new ApiError(403, refused.code, refused.message);
  return user;
}

export const getUser = (id: string) => findSummary(db.orm.public, id);

export async function setStatus(
  actor: Actor,
  by: AuthUser,
  id: string,
  { status }: UserStatusInput,
) {
  return db.transaction(async (tx) => {
    const t = tx.orm.public;
    const user = await loadChangeable(t, by, id);
    if (user.status === status) return user;

    await t.User.where({ id }).update({ status });
    // Signs them out; an access token already issued lasts until it expires.
    if (status !== "ACTIVE")
      await t.AuthSession.where({ userId: id }).deleteAll();
    await audit(t, actor, {
      action: "UPDATE",
      entityType: "User",
      entityId: id,
      before: { status: user.status },
      after: { status },
    });
    return findSummary(t, id);
  });
}

export async function setAdmin(
  actor: Actor,
  by: AuthUser,
  id: string,
  { isAdmin }: UserAdminInput,
) {
  return db.transaction(async (tx) => {
    const t = tx.orm.public;
    const user = await loadChangeable(t, by, id);
    if (user.roles.includes(ROLES.ADMIN) === isAdmin) return user;

    const roleId = async (name: string) => {
      const role = await t.Role.where({ name }).first();
      if (!role)
        throw new Error(`Role ${name} is missing; run the database seed`);
      return role.id;
    };
    const adminRoleId = await roleId(ROLES.ADMIN);
    if (isAdmin) {
      await t.UserRole.create({ userId: id, roleId: adminRoleId });
    } else {
      await t.UserRole.where({ userId: id, roleId: adminRoleId }).deleteAll();
      // Never leave an account without a role.
      if (user.roles.length === 1)
        await t.UserRole.create({
          userId: id,
          roleId: await roleId(ROLES.CUSTOMER),
        });
    }

    const updated = await findSummary(t, id);
    await audit(t, actor, {
      action: "UPDATE",
      entityType: "User",
      entityId: id,
      before: { roles: user.roles },
      after: { roles: updated.roles },
    });
    return updated;
  });
}

// Soft delete: bookings and the audit log keep referencing the user.
export async function deleteUser(actor: Actor, by: AuthUser, id: string) {
  await db.transaction(async (tx) => {
    const t = tx.orm.public;
    const user = await loadChangeable(t, by, id);
    const now = new Date();
    const open = await t.Booking.where({ userId: id })
      .where((b) => and(b.status.in(BLOCKING_STATUSES), b.returnAt.gt(now)))
      .first();
    if (open)
      throw ApiError.conflict(
        "This user has active or upcoming bookings; cancel or finish them first",
        "USER_HAS_BOOKINGS",
      );

    await t.User.where({ id }).update({ deletedAt: now, status: "INACTIVE" });
    await t.AuthSession.where({ userId: id }).deleteAll();
    await audit(t, actor, {
      action: "DELETE",
      entityType: "User",
      entityId: id,
      before: { status: user.status, roles: user.roles },
    });
  });
}
