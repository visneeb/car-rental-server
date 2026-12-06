import { z } from "zod";
import { db } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import { currencyRegions } from "./currency-regions";

// European Central Bank reference rates; no key, and nothing about our users is sent.
const SOURCE = "https://api.frankfurter.dev/v1/latest?base=EUR";
const FRESH_MS = 12 * 60 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;

const responseSchema = z.object({
  base: z.literal("EUR"),
  date: z.iso.date(),
  rates: z.record(z.string().length(3), z.number().positive()),
});

export interface ExchangeRates {
  date: string;
  /** Units of each currency per 1 EUR. */
  rates: Record<string, number>;
}

/** Cached rates. If the source fails, the last good ones are served; they carry their date. */
export function createRateSource(
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now,
) {
  let cached: ExchangeRates | null = null;
  let nextTry = 0;
  let loading: Promise<void> | null = null;

  const load = async () => {
    try {
      const res = await fetcher(SOURCE, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { date, rates } = responseSchema.parse(await res.json());
      cached = { date, rates: { ...rates, EUR: 1 } };
      nextTry = now() + FRESH_MS;
    } catch (err) {
      console.error("Exchange rates unavailable:", err);
      nextTry = now() + RETRY_MS;
    }
  };

  return async function getRates(): Promise<ExchangeRates> {
    // Concurrent requests share one download.
    if (now() >= nextTry)
      await (loading ??= load().finally(() => (loading = null)));
    else if (loading) await loading;
    if (!cached)
      throw new ApiError(
        503,
        "RATES_UNAVAILABLE",
        "Exchange rates are unavailable right now",
      );
    return cached;
  };
}

export const getRates = createRateSource();

export async function getCurrencyRegions() {
  return currencyRegions(await db.orm.public.Country.all());
}
