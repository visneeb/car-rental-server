import { z } from "zod";

// A malformed id would otherwise reach Postgres as an invalid uuid and fail as a 500.
export const idParamsSchema = z.strictObject({ id: z.uuid() });

const CURRENCIES = new Set(Intl.supportedValuesOf("currency"));

export const currencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((c) => CURRENCIES.has(c), "Use a currency code like THB");

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type Pagination = z.infer<typeof paginationSchema>;

export const pageMeta = ({ page, pageSize }: Pagination, total: number) => ({
  page,
  pageSize,
  total,
  totalPages: Math.ceil(total / pageSize),
});
