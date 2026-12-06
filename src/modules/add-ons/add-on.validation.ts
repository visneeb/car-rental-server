import { z } from "zod";
import { ADD_ON_INPUT_TYPES } from "./add-on.types";

const name = z.string().trim().min(1).max(100);
// Empty text means no description.
const description = z
  .string()
  .trim()
  .max(1000)
  .nullable()
  .transform((s) => s || null);
const inputType = z.enum(ADD_ON_INPUT_TYPES);
const MAX_ADD_ON_PRICE = 1_000_000;

export const createAddOnSchema = z.strictObject({
  // The stable identifier, e.g. CHILD_SEAT; it cannot be changed later.
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{2,50}$/, "Use 2-50 letters, numbers or _"),
  name,
  description: description.optional(),
  inputType: inputType.optional(), // QUANTITY when left out
});

// Missing = unchanged. Add-ons are switched off, never deleted: bookings point at them.
export const updateAddOnSchema = z.strictObject({
  name: name.optional(),
  description: description.optional(),
  inputType: inputType.optional(),
  isActive: z.boolean().optional(),
});

// How one car offers an add-on. The currency comes from the car's branch, never from the client.
export const offerAddOnSchema = z.strictObject({
  price: z
    .string()
    .trim()
    .regex(/^\d{1,10}(\.\d{1,2})?$/, "Use an amount like 49.90")
    .refine(
      (p) => Number(p) <= MAX_ADD_ON_PRICE,
      `At most ${MAX_ADD_ON_PRICE}`,
    ),
  pricingUnit: z.enum(["PER_BOOKING", "PER_DAY", "PER_HOUR"]),
  // A booking accepts at most 10 of an option (booking.validation.ts).
  maxQuantity: z.number().int().min(1).max(10),
});

export const carAddOnParamsSchema = z.strictObject({
  id: z.uuid(),
  addOnId: z.uuid(),
});

export type CreateAddOnInput = z.infer<typeof createAddOnSchema>;
export type UpdateAddOnInput = z.infer<typeof updateAddOnSchema>;
export type OfferAddOnInput = z.infer<typeof offerAddOnSchema>;
