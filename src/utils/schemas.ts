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
  // Capped so the row offset stays a number the database accepts.
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type Pagination = z.infer<typeof paginationSchema>;

export const pageMeta = ({ page, pageSize }: Pagination, total: number) => ({
  page,
  pageSize,
  total,
  totalPages: Math.ceil(total / pageSize),
});

// An instant with an explicit offset, e.g. "2026-12-05T10:00:00+07:00", so the time is never ambiguous.
export const instantSchema = z.iso
  .datetime({ offset: true })
  .transform((s) => new Date(s));

// For `.refine(...timeWindowRule)` on a query with optional `from` and `to` instants.
export const timeWindowRule: [
  (v: { from?: Date | undefined; to?: Date | undefined }) => boolean,
  { message: string; path: string[] },
] = [
  (v) => !v.from || !v.to || v.from < v.to,
  { message: "from must be before to", path: ["to"] },
];
