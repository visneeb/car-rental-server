import type { RequestHandler } from "express";
import type { RoleName } from "../modules/auth/auth.types";
import { ApiError } from "../utils/api-error";

export const authorize =
  (...allowed: RoleName[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) {
      next(ApiError.unauthorized());
      return;
    }
    if (!req.user.roles.some((role) => allowed.includes(role))) {
      next(ApiError.forbidden());
      return;
    }
    next();
  };
