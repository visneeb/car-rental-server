import { z } from "zod";
import { paginationSchema } from "../../utils/schemas";
import { BOOKING_STATUSES } from "./booking.types";

const instant = z.iso.datetime({ offset: true }).transform((s) => new Date(s));

export const adminBookingQuerySchema = paginationSchema
  .extend({
    status: z.enum(BOOKING_STATUSES).optional(),
    locationId: z.uuid().optional(), // pick-up branch
    userId: z.uuid().optional(), // the customer
    // Pick-up time window, e.g. "today's pick-ups".
    from: instant.optional(),
    to: instant.optional(),
    // Booking number or customer email, partial match.
    q: z.string().trim().min(2).max(100).optional(),
  })
  .strict()
  .refine((v) => !v.from || !v.to || v.from < v.to, {
    message: "from must be before to",
    path: ["to"],
  });

export const adminNoteSchema = z.strictObject({
  adminNote: z.string().trim().max(2000).nullable(),
});

// PENDING is only ever the starting status, so it is never a target.
export const adminStatusSchema = z
  .strictObject({
    status: z.enum(BOOKING_STATUSES).exclude(["PENDING"]),
    reason: z.string().trim().min(3).max(500).optional(),
  })
  .refine(
    (v) => (v.status !== "REJECTED" && v.status !== "CANCELLED") || v.reason,
    { message: "A reason is required to reject or cancel", path: ["reason"] },
  );

export type AdminBookingQuery = z.infer<typeof adminBookingQuerySchema>;
export type AdminNoteInput = z.infer<typeof adminNoteSchema>;
export type AdminStatusInput = z.infer<typeof adminStatusSchema>;
