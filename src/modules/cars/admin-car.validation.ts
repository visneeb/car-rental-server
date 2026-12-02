import { z } from "zod";
import { paginationSchema } from "../../utils/schemas";
import { CAR_CATEGORIES } from "./car.validation";

export const adminCarQuerySchema = paginationSchema
  .extend({
    status: z.enum(["AVAILABLE", "MAINTENANCE", "RETIRED"]).optional(),
    category: z.enum(CAR_CATEGORIES).optional(),
    locationId: z.uuid().optional(),
    q: z.string().trim().min(2).max(100).optional(),
    includeDeleted: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
  })
  .strict();

export type AdminCarQuery = z.infer<typeof adminCarQuerySchema>;
