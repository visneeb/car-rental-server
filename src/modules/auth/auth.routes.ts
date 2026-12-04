import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate";
import { createLimiter } from "../../middlewares/rate-limit";
import { validate } from "../../middlewares/validate";
import * as authController from "./auth.controller";
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
} from "./auth.validation";

// Slows down password guessing and mass sign-ups from one IP.
export const credentialLimiter = createLimiter(
  15 * 60 * 1000,
  20,
  "Too many attempts. Please try again later.",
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
