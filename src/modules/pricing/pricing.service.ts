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
export const fromCents = (cents: number): string => (cents / 100).toFixed(2);

export function rentalCents(
  period: BillablePeriod,
  rate: { hourlyRate: string; dailyRate: string },
): number {
  return (
    period.days * toCents(rate.dailyRate) +
    period.hours * toCents(rate.hourlyRate)
  );
}
