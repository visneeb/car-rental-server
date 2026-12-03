import { ROLES, type AuthUser, type RoleName } from "../auth/auth.types";

/** Why `actor` may not change `target`'s account, or null if they may. */
export function accountChangeError(
  actor: AuthUser,
  target: { id: string; roles: RoleName[] },
) {
  if (target.id === actor.id)
    return {
      code: "CANNOT_CHANGE_SELF",
      message: "You cannot change your own account here",
    };
  // Never editable, so there is always a super admin left.
  if (target.roles.includes(ROLES.SUPER_ADMIN))
    return {
      code: "SUPER_ADMIN_LOCKED",
      message: "Super admin accounts cannot be changed",
    };
  // Otherwise anyone with users.manage could lock out the other admins.
  if (
    target.roles.includes(ROLES.ADMIN) &&
    !actor.roles.includes(ROLES.SUPER_ADMIN)
  )
    return {
      code: "FORBIDDEN",
      message: "Only a super admin can change an admin account",
    };
  return null;
}
