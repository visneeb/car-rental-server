import type { RequestHandler } from "express";
import { verifyAccessToken } from "../modules/auth/auth.service";
import { ApiError } from "../utils/api-error";

export const authenticate: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ")
    ? header.slice("Bearer ".length).trim()
    : undefined;
  if (!token) {
    next(ApiError.unauthorized());
    return;
  }

  const user = verifyAccessToken(token);
  if (!user) {
    next(
      ApiError.unauthorized(
        "Access token is invalid or expired",
        "INVALID_TOKEN",
      ),
    );
    return;
  }
  req.user = user;
  next();
};
