import type { AddOnInputType } from "../add-ons/add-on.types";
import { localParts } from "../../utils/date-time";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_HOURLY_HOURS = 8;
const LATE_RETURN_MINUTES = 14 * 60;

export type OptionPricingUnit = "PER_BOOKING" | "PER_DAY" | "PER_HOUR";

export interface BillablePeriod {
  days: number;
  hours: number;
}

export function billablePeriod(
  pickupAt: Date,
  returnAt: Date,
  timeZone: string,
): BillablePeriod {
  const ms = returnAt.getTime() - pickupAt.getTime();
  if (!(ms > 0)) throw new RangeError("returnAt must be after pickupAt");

  let days = Math.floor(ms / DAY_MS);
  let hours = Math.ceil((ms % DAY_MS) / HOUR_MS);

  const { hour, minute } = localParts(returnAt, timeZone);
  if (
    hours > MAX_HOURLY_HOURS ||
    (hours > 0 && hour * 60 + minute > LATE_RETURN_MINUTES)
  ) {
    days += 1;
    hours = 0;
  }
  return { days, hours };
}

export function optionUnits(
  unit: OptionPricingUnit,
  { days, hours }: BillablePeriod,
): number {
  if (unit === "PER_BOOKING") return 1;
  if (unit === "PER_DAY") return days + (hours > 0 ? 1 : 0);
  return days * 24 + hours;
}

export const toCents = (amount: string | number): number =>
  Math.round(Number(amount) * 100);
// The largest amount a numeric(12,2) column holds.
export const MAX_AMOUNT_CENTS = 999_999_999_999;

export const fromCents = (cents: number): string => (cents / 100).toFixed(2);

export interface QuoteOption {
  carOptionId: string;
  name: string;
  inputType: AddOnInputType;
  pricingUnit: OptionPricingUnit;
  unitPrice: string;
  quantity: number;
}

/* Full price breakdown for a rental. Sums in integer cents so decimals never drift. */
export function quote(
  period: BillablePeriod,
  rate: { hourlyRate: string; dailyRate: string },
  options: QuoteOption[],
) {
  const lines = options.map((o) => ({
    ...o,
    totalPrice: fromCents(
      toCents(o.unitPrice) * o.quantity * optionUnits(o.pricingUnit, period),
    ),
  }));
  const rental = rentalCents(period, rate);
  const optionsTotal = lines.reduce((sum, l) => sum + toCents(l.totalPrice), 0);
  return {
    billedDays: period.days,
    billedHours: period.hours,
    hourlyRate: rate.hourlyRate,
    dailyRate: rate.dailyRate,
    options: lines,
    rentalAmount: fromCents(rental),
    optionsAmount: fromCents(optionsTotal),
    discountAmount: "0.00",
    taxAmount: "0.00",
    totalAmount: fromCents(rental + optionsTotal),
  };
}

export type Quote = ReturnType<typeof quote>;

export function rentalCents(
  period: BillablePeriod,
  rate: { hourlyRate: string; dailyRate: string },
): number {
  return (
    period.days * toCents(rate.dailyRate) +
    period.hours * toCents(rate.hourlyRate)
  );
}
