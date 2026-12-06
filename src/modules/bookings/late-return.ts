import {
  billablePeriod,
  fromCents,
  rentalCents,
} from "../pricing/pricing.service";

// Up to this late is free. Beyond it, the whole delay is priced.
export const GRACE_MINUTES = 30;

export interface RentedPeriod {
  pickupAt: Date;
  returnAt: Date;
  timezone: string;
  billedDays: number;
  billedHours: number;
  dailyRate: string;
  hourlyRate: string;
}

/* The suggested fee is the extra rental time only, at the rates the booking was made with. */
export function lateReturn(b: RentedPeriod, actualReturnAt: Date) {
  const lateMs = Math.max(0, actualReturnAt.getTime() - b.returnAt.getTime());
  let cents = 0;
  if (lateMs > GRACE_MINUTES * 60_000) {
    const actual = billablePeriod(b.pickupAt, actualReturnAt, b.timezone);
    const booked = { days: b.billedDays, hours: b.billedHours };
    cents = Math.max(0, rentalCents(actual, b) - rentalCents(booked, b));
  }
  return {
    lateMinutes: Math.floor(lateMs / 60_000),
    suggestedFee: fromCents(cents),
  };
}
