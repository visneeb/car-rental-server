import { z } from "zod";

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9 ()-]{5,28}$/, "Invalid phone number");

export const nameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(100, "Name must be at most 100 characters");

export const updateMeSchema = z
  .strictObject({
    firstName: nameSchema,
    lastName: nameSchema,
    phone: phoneSchema.nullable(),
    dateOfBirth: z.iso
      .date()
      .refine(
        (d) => new Date(d) < new Date(),
        "Date of birth must be in the past",
      )
      .nullable(),
    address: z
      .string()
      .trim()
      .max(500, "Address must be at most 500 characters")
      .nullable(),
  })
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Provide at least one field to update",
  );

export type UpdateMeInput = z.infer<typeof updateMeSchema>;
