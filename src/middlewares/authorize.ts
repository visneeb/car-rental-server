import type { RequestHandler } from "express";
import { ROLES } from "../modules/auth/auth.types";
import { getPermissions } from "../modules/permissions/permission.service";
import type { PermissionKey } from "../modules/permissions/permission.types";
import { ApiError } from "../utils/api-error";

export const authorize =
  (...required: PermissionKey[]): RequestHandler =>
  async (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (req.user.roles.includes(ROLES.SUPER_ADMIN)) return next();
    if (required.length === 0) return next(ApiError.forbidden());

    const granted = await getPermissions(req.user.roles);
    if (!required.every((p) => granted.has(p)))
      return next(ApiError.forbidden());
    next();
  };
