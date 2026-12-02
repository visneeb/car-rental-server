import { Router } from "express";
import { createLimiter } from "../../middlewares/rate-limit";
import { validate } from "../../middlewares/validate";
import * as authController from "./auth.controller";
import { loginSchema, registerSchema } from "./auth.validation";

// Slows down password guessing and mass sign-ups from one IP.
const credentialLimiter = createLimiter(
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
authRoutes.post("/refresh", authController.refresh);
authRoutes.post("/logout", authController.logout);
