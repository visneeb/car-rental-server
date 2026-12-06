import { z } from "zod";
import {
  instantSchema,
  paginationSchema,
  timeWindowRule,
} from "../../utils/schemas";
import { BOOKING_STATUSES } from "./booking.types";

export const adminBookingQuerySchema = paginationSchema
  .extend({
    status: z.enum(BOOKING_STATUSES).optional(),
    locationId: z.uuid().optional(), // pick-up branch
    userId: z.uuid().optional(), // the customer
    // Cars still out after their return time.
    lateReturn: z.literal("true").optional(),
    // Pick-up time window, e.g. "today's pick-ups".
    from: instantSchema.optional(),
    to: instantSchema.optional(),
    // Booking number or customer email, partial match.
    q: z.string().trim().min(2).max(100).optional(),
  })
  .strict()
  .refine(...timeWindowRule);

export const lateFeeQuerySchema = z.strictObject({ returnedAt: instantSchema });

export const adminNoteSchema = z.strictObject({
  adminNote: z.string().trim().max(2000).nullable(),
});

// PENDING is only ever the starting status, so it is never a target.
export const adminStatusSchema = z
  .strictObject({
    status: z.enum(BOOKING_STATUSES).exclude(["PENDING"]),
    reason: z.string().trim().min(3).max(500).optional(),
    // When completing: when the car came back (default now) and what to charge (default: suggested).
    returnedAt: instantSchema.optional(),
    lateFee: z
      .string()
      .trim()
      .regex(/^\d{1,10}(\.\d{1,2})?$/, "Use an amount like 49.90")
      .optional(),
  })
  .refine(
    (v) =>
      v.status === "COMPLETED" || (!v.returnedAt && v.lateFee === undefined),
    { message: "Only a completed rental has a return", path: ["status"] },
  )
  .refine(
    (v) => (v.status !== "REJECTED" && v.status !== "CANCELLED") || v.reason,
    { message: "A reason is required to reject or cancel", path: ["reason"] },
  );

export type AdminBookingQuery = z.infer<typeof adminBookingQuerySchema>;
export type AdminNoteInput = z.infer<typeof adminNoteSchema>;
export type AdminStatusInput = z.infer<typeof adminStatusSchema>;
