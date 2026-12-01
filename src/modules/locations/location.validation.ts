import { z } from "zod";

export const countryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Use a 2-letter country code");

export const locationQuerySchema = z.strictObject({
  country: countryCodeSchema.optional(),
});

export type LocationQuery = z.infer<typeof locationQuerySchema>;
