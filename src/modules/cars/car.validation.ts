import { z } from "zod";
import { paginationSchema } from "../../utils/schemas";
import { countryCodeSchema } from "../locations/location.validation";

export const CAR_CATEGORIES = [
  "ECONOMY",
  "COMPACT",
  "SEDAN",
  "SUV",
  "PICKUP",
  "VAN",
  "LUXURY",
  "SPORTS",
  "ELECTRIC",
] as const;

const instant = z.iso.datetime({ offset: true }).transform((s) => new Date(s));

export const carQuerySchema = paginationSchema
  .extend({
    country: countryCodeSchema.optional(),
    locationId: z.uuid().optional(),
    category: z.enum(CAR_CATEGORIES).optional(),
    transmission: z.enum(["AUTOMATIC", "MANUAL"]).optional(),
    minSeats: z.coerce.number().int().min(1).max(20).optional(),
    // Both given: hide cars already booked in that window.
    pickupAt: instant.optional(),
    returnAt: instant.optional(),
  })
  .strict()
  .refine((q) => !q.pickupAt === !q.returnAt, {
    message: "Give both pickupAt and returnAt, or neither",
    path: ["returnAt"],
  })
  .refine((q) => !q.pickupAt || !q.returnAt || q.returnAt > q.pickupAt, {
    message: "Return must be after pick-up",
    path: ["returnAt"],
  });

export type CarQuery = z.infer<typeof carQuerySchema>;
