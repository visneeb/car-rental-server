import { Router } from "express";
import { validate } from "../../middlewares/validate";
import { credentialLimiter } from "../auth/auth.routes";
import * as guestBookingController from "./guest-booking.controller";
import { guestBookingSchema } from "./guest-booking.validation";

// Mounted at /auth: it signs the new customer in.
export const guestBookingRoutes = Router();

// A visitor's first booking creates their account.
guestBookingRoutes.post(
  "/register-and-book",
  credentialLimiter,
  validate({ body: guestBookingSchema }),
  guestBookingController.registerWithBooking,
);
