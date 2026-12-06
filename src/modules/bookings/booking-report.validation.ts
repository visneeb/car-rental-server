import { z } from "zod";
import { instantSchema, timeWindowRule } from "../../utils/schemas";

// Pick-up time window; both ends optional.
export const bookingReportQuerySchema = z
  .strictObject({
    from: instantSchema.optional(),
    to: instantSchema.optional(),
  })
  .refine(...timeWindowRule);

export type BookingReportQuery = z.infer<typeof bookingReportQuerySchema>;
