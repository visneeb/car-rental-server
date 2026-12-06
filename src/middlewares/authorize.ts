import type { RequestHandler } from "express";
import { ROLES } from "../modules/auth/auth.types";
import { getPermissions } from "../modules/roles/role.service";
import type { PermissionKey } from "../modules/roles/role.types";
import { findPublicUser } from "../modules/users/user.service";
import { ApiError } from "../utils/api-error";

export const authorize =
  (...required: PermissionKey[]): RequestHandler =>
  async (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    // Roles in the token can be 15 minutes old; staff rights are read fresh.
    const user = await findPublicUser(req.user.id);
    if (user?.status !== "ACTIVE") return next(ApiError.forbidden());
    req.user = { id: user.id, roles: user.roles };
    if (user.roles.includes(ROLES.SUPER_ADMIN)) return next();
    if (required.length === 0) return next(ApiError.forbidden());

    const granted = await getPermissions(req.user.roles);
    if (!required.every((p) => granted.has(p)))
      return next(ApiError.forbidden());
    next();
  };
