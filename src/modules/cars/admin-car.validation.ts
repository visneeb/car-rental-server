import { z } from "zod";
import { paginationSchema } from "../../utils/schemas";
import {
  CAR_CATEGORIES,
  CAR_STATUSES,
  FUEL_TYPES,
  TRANSMISSIONS,
} from "./car.validation";

export const adminCarQuerySchema = paginationSchema
  .extend({
    status: z.enum(CAR_STATUSES).optional(),
    category: z.enum(CAR_CATEGORIES).optional(),
    locationId: z.uuid().optional(),
    q: z.string().trim().min(2).max(100).optional(),
    includeDeleted: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
  })
  .strict();

const money = z
  .string()
  .trim()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, "Use an amount like 49.90");

const rateSchema = z.strictObject({
  currencyCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a currency code like THB"),
  hourlyRate: money,
  dailyRate: money,
});

const rates = z
  .array(rateSchema)
  .min(1)
  .max(20)
  .refine(
    (r) => new Set(r.map((x) => x.currencyCode)).size === r.length,
    "Give each currency only once",
  );

// What identical cars share. It needs a price in at least one currency.
export const createCarModelSchema = z.strictObject({
  brand: z.string().trim().min(1).max(50),
  model: z.string().trim().min(1).max(80),
  year: z
    .number()
    .int()
    .min(1980)
    .max(new Date().getFullYear() + 1),
  category: z.enum(CAR_CATEGORIES),
  transmission: z.enum(TRANSMISSIONS),
  fuelType: z.enum(FUEL_TYPES),
  seats: z.number().int().min(1).max(20),
  doors: z.number().int().min(1).max(6),
  // No .default() here: the service fills 0 / [] on create, so .partial() below really means "unchanged".
  luggageCapacity: z.number().int().min(0).max(20).optional(),
  features: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
  description: z.string().trim().min(1).max(5000).optional(),
  imageUrl: z.url().max(500).optional(),
  rates,
});

// Every field optional (missing = unchanged); null clears the description.
// `rates` adds or replaces the listed currencies and leaves the others alone.
// shortcut: no way to remove the photo (imageUrl only replaces it); add imageUrl null when needed.
export const updateCarModelSchema = createCarModelSchema.partial().extend({
  description: createCarModelSchema.shape.description.nullable(),
});

// One physical car of an existing model.
export const createCarSchema = z.strictObject({
  modelId: z.uuid(),
  locationId: z.uuid(),
  licensePlate: z.string().trim().toUpperCase().min(1).max(20),
  color: z.string().trim().min(1).max(30).optional(),
  mileageKm: z.number().int().min(0).optional(),
});

// Missing = unchanged; null clears the optional fields.
export const updateCarSchema = createCarSchema.partial().extend({
  color: createCarSchema.shape.color.nullable(),
  mileageKm: createCarSchema.shape.mileageKm.nullable(),
});

export type CreateCarModelInput = z.infer<typeof createCarModelSchema>;
export type UpdateCarModelInput = z.infer<typeof updateCarModelSchema>;
export type RateInput = z.infer<typeof rateSchema>;
export type CreateCarInput = z.infer<typeof createCarSchema>;

export const carStatusSchema = z.strictObject({ status: z.enum(CAR_STATUSES) });

export type CarStatusInput = z.infer<typeof carStatusSchema>;

export type UpdateCarInput = z.infer<typeof updateCarSchema>;

export type AdminCarQuery = z.infer<typeof adminCarQuerySchema>;
