import { z } from "zod";
import { registerSchema } from "../auth/auth.validation";
import { createBookingSchema } from "./booking.validation";

export const guestBookingSchema = z.strictObject({
  account: registerSchema,
  booking: createBookingSchema,
});

export type GuestBookingInput = z.infer<typeof guestBookingSchema>;
