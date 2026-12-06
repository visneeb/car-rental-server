import { z } from "zod";
import { currencyCodeSchema } from "../../utils/schemas";

export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Use a 2-letter country code");

// hasCars=true: only countries where a customer can find a car now.
export const countryQuerySchema = z.strictObject({
  hasCars: z.literal("true").optional(),
});

export type CountryQuery = z.infer<typeof countryQuerySchema>;

export const locationQuerySchema = z.strictObject({
  country: countryCodeSchema.optional(),
});

export type LocationQuery = z.infer<typeof locationQuerySchema>;

// Intl is asked directly: supportedValuesOf("timeZone") leaves out valid aliases.
const isTimezone = (timeZone: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
};

const timezoneSchema = z
  .string()
  .trim()
  .max(64)
  .refine(isTimezone, "Use a timezone like Asia/Bangkok");

export const createCountrySchema = z.strictObject({
  code: countryCodeSchema,
  name: z.string().trim().min(1).max(100),
  currencyCode: currencyCodeSchema,
  defaultTimezone: timezoneSchema,
});

export type CreateCountryInput = z.infer<typeof createCountrySchema>;

export const createLocationSchema = z.strictObject({
  countryCode: countryCodeSchema,
  code: z.string().trim().toUpperCase().min(1).max(20),
  name: z.string().trim().min(1).max(150),
  city: z.string().trim().min(1).max(100),
  address: z.string().trim().min(1).max(500),
  timezone: timezoneSchema,
  phone: z.string().trim().min(1).max(30).optional(),
});

export type CreateLocationInput = z.infer<typeof createLocationSchema>;
