import { localParts } from "../utils/timezone";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_HOURLY_HOURS = 8; // more than this in the last partial day bills a full day
const LATE_RETURN_MINUTES = 14 * 60; // a return after 14:00 local time bills a full day

export type OptionPricingUnit = "PER_BOOKING" | "PER_DAY" | "PER_HOUR";

export interface BillablePeriod {
  days: number;
  hours: number;
}

/**
 * Pricing rules from the spec, evaluated in the pick-up branch's timezone:
 * - every full 24h from pick-up is 1 day; the remainder is billed hourly (partial hours round up)
 * - remainder > 8 hours, or a return after 14:00 local, turns the remainder into 1 more day
 * e.g. 10:00-12:00 = 2h, 10:00-15:00 = 1 day, 10:00 -> next day 11:00 = 1 day + 1h
 */
export function billablePeriod(pickupAt: Date, returnAt: Date, timeZone: string): BillablePeriod {
  const ms = returnAt.getTime() - pickupAt.getTime();
  if (!(ms > 0)) throw new RangeError("returnAt must be after pickupAt");

  // shortcut: counts 24h blocks, so a rental spanning a DST change is off by one hour; use calendar days if that matters.
  let days = Math.floor(ms / DAY_MS);
  let hours = Math.ceil((ms % DAY_MS) / HOUR_MS);

  const { hour, minute } = localParts(returnAt, timeZone);
  if (hours > MAX_HOURLY_HOURS || (hours > 0 && hour * 60 + minute > LATE_RETURN_MINUTES)) {
    days += 1;
    hours = 0;
  }
  return { days, hours };
}

export function optionUnits(unit: OptionPricingUnit, { days, hours }: BillablePeriod): number {
  if (unit === "PER_BOOKING") return 1;
  if (unit === "PER_DAY") return days + (hours > 0 ? 1 : 0); // a partial day counts as one
  return days * 24 + hours;
}

// Money is handled in integer minor units to avoid float rounding; DB values are decimal strings.
export const toCents = (amount: string | number): number => Math.round(Number(amount) * 100);
export const fromCents = (cents: number): string => (cents / 100).toFixed(2);

export function rentalCents(period: BillablePeriod, rate: { hourlyRate: string; dailyRate: string }): number {
  return period.days * toCents(rate.dailyRate) + period.hours * toCents(rate.hourlyRate);
}
