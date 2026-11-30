import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { validate } from "../../middlewares/validate";
import { ApiError } from "../../utils/api-error";
import * as authController from "./auth.controller";
import { loginSchema, registerSchema } from "./auth.validation";

// Slows down password guessing and mass sign-ups from one IP.
const credentialLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(
      new ApiError(
        429,
        "TOO_MANY_REQUESTS",
        "Too many attempts. Please try again later.",
      ),
    );
  },
});

export const authRoutes = Router();

authRoutes.post(
  "/register",
  credentialLimiter,
  validate({ body: registerSchema }),
  authController.register,
);
authRoutes.post(
  "/login",
  credentialLimiter,
  validate({ body: loginSchema }),
  authController.login,
);
authRoutes.post("/refresh", authController.refresh);
authRoutes.post("/logout", authController.logout);
