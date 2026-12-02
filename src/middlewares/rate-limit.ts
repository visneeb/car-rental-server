import { rateLimit } from "express-rate-limit";
import { ApiError } from "../utils/api-error";

/* Per-IP limiter that fails with the API's standard 429 error. */
export const createLimiter = (
  windowMs: number,
  limit: number,
  message = "Too many requests. Please try again later.",
) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new ApiError(429, "TOO_MANY_REQUESTS", message)),
  });

// Whole API, a loose ceiling against floods; the auth routes add a stricter one.
// shortcut: counts live in memory and per IP; behind a proxy set "trust proxy", with several instances use a shared store.
export const apiLimiter = createLimiter(15 * 60 * 1000, 600);
