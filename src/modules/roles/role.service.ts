import { db } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import { audit, type Actor } from "../audit/audit.service";
import { ROLES, type RoleName } from "../auth/auth.types";
import { isPermissionKey, type PermissionKey } from "./role.types";

/* Permissions granted to any of the given roles. */
export async function getPermissions(
  roles: RoleName[],
): Promise<Set<PermissionKey>> {
  if (roles.length === 0) return new Set();
  const rows = await db.orm.public.Role.where((r) => r.name.in(roles))
    .include("rolePermissions")
    .all();
  return new Set(
    rows.flatMap((r) =>
      r.rolePermissions
        .map((rp): string => rp.permission)
        .filter(isPermissionKey),
    ),
  );
}

export async function listRoles() {
  const roles = await db.orm.public.Role.include("rolePermissions").all();
  return roles.map((r) => ({
    name: r.name,
    description: r.description,
    permissions: r.rolePermissions
      .map((rp): string => rp.permission)
      .filter(isPermissionKey),
  }));
}

/* Replaces the role's permission set. */
export async function setRolePermissions(
  actor: Actor,
  roleName: string,
  permissions: PermissionKey[],
) {
  if (roleName === ROLES.SUPER_ADMIN)
    throw ApiError.badRequest(
      "SUPER_ADMIN already has every permission",
      undefined,
      "ROLE_NOT_EDITABLE",
    );

  // Anyone can register as a customer, so a permission here would be public.
  if (roleName === ROLES.CUSTOMER && permissions.length > 0)
    throw ApiError.badRequest(
      "The customer role cannot have staff permissions",
      undefined,
      "ROLE_NOT_EDITABLE",
    );

  await db.transaction(async (tx) => {
    const t = tx.orm.public;
    const role = await t.Role.where({ name: roleName })
      .include("rolePermissions")
      .first();
    if (!role) throw ApiError.notFound("Role not found", "ROLE_NOT_FOUND");
    const before = role.rolePermissions
      .map((rp): string => rp.permission)
      .sort();
    const after = [...new Set(permissions)].sort();

    await t.RolePermission.where({ roleId: role.id }).deleteAll();
    for (const permission of after)
      await t.RolePermission.create({ roleId: role.id, permission });
    await audit(t, actor, {
      action: "UPDATE",
      entityType: "Role",
      entityId: role.id,
      before: { permissions: before },
      after: { permissions: after },
    });
  });
  return (await listRoles()).find((r) => r.name === roleName)!;
}
