import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate";
import { createLimiter } from "../../middlewares/rate-limit";
import { validate } from "../../middlewares/validate";
import * as authController from "./auth.controller";
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  type LoginInput,
} from "./auth.validation";

// Slows down password guessing and mass sign-ups from one IP.
export const credentialLimiter = createLimiter(
  15 * 60 * 1000,
  20,
  "Too many attempts. Please try again later.",
);

// Failed logins per account, so guessing from many IPs is slowed too.
// shortcut: someone can lock a known email out for 15 minutes; add a CAPTCHA if that happens.
const accountLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  "Too many attempts. Please try again later.",
  {
    skipSuccessfulRequests: true,
    keyGenerator: (req) => (req.body as LoginInput).email,
  },
);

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
  accountLimiter,
  authController.login,
);
// Under /auth so the new refresh cookie is scoped like the others.
authRoutes.post(
  "/change-password",
  credentialLimiter,
  authenticate,
  validate({ body: changePasswordSchema }),
  authController.changePassword,
);
authRoutes.post("/refresh", authController.refresh);
authRoutes.post("/logout", authController.logout);
