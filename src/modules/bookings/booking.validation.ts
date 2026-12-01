import { z } from "zod";
import { paginationSchema } from "../../utils/schemas";
import { BOOKING_STATUSES } from "./booking.types";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RENTAL_DAYS = 30;
const MAX_ADVANCE_DAYS = 365;

// Instants with an explicit offset, e.g. "2026-12-05T10:00:00+07:00", so the time is never ambiguous.
const instant = z.iso.datetime({ offset: true }).transform((s) => new Date(s));

const optionsSchema = z
  .array(
    z.strictObject({
      carOptionId: z.uuid(),
      quantity: z.number().int().min(1).max(10),
    }),
  )
  .max(20)
  .default([])
  .refine(
    (opts) => new Set(opts.map((o) => o.carOptionId)).size === opts.length,
    "Each option may appear only once",
  );

const rentalFields = {
  pickupAt: instant,
  returnAt: instant,
  returnLocationId: z.uuid().optional(),
  options: optionsSchema,
};

type RentalFields = { pickupAt: Date; returnAt: Date };

const checkPeriod = (
  { pickupAt, returnAt }: RentalFields,
  ctx: z.RefinementCtx,
) => {
  // Zod still runs this when a date failed to parse; that field already has its own issue.
  if (!(pickupAt instanceof Date) || !(returnAt instanceof Date)) return;
  const now = Date.now();
  const issue = (path: string, message: string) =>
    ctx.addIssue({ code: "custom", path: [path], message });
  if (pickupAt.getTime() <= now)
    issue("pickupAt", "Pick-up must be in the future");
  if (pickupAt.getTime() > now + MAX_ADVANCE_DAYS * DAY_MS)
    issue("pickupAt", `Pick-up must be within ${MAX_ADVANCE_DAYS} days`);
  if (returnAt <= pickupAt) issue("returnAt", "Return must be after pick-up");
  if (returnAt.getTime() - pickupAt.getTime() > MAX_RENTAL_DAYS * DAY_MS)
    issue("returnAt", `A rental may last at most ${MAX_RENTAL_DAYS} days`);
};

export const quoteSchema = z
  .strictObject(rentalFields)
  .superRefine(checkPeriod);

export const createBookingSchema = z
  .strictObject({
    ...rentalFields,
    carId: z.uuid(),
    driverLicenseNumber: z.string().trim().min(3).max(50).optional(),
    driverLicenseCountry: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    customerNote: z.string().trim().max(1000).optional(),
  })
  .superRefine(checkPeriod);

export const bookingQuerySchema = paginationSchema.extend({
  status: z.enum(BOOKING_STATUSES).optional(),
});

// Customers can only cancel; admins get their own status endpoint.
export const customerStatusSchema = z.strictObject({
  status: z.literal("CANCELLED"),
  reason: z.string().trim().max(500).optional(),
});

export type QuoteInput = z.infer<typeof quoteSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type BookingQuery = z.infer<typeof bookingQuerySchema>;
export type CustomerStatusInput = z.infer<typeof customerStatusSchema>;
