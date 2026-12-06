import { localParts } from "../../utils/date-time";
import { fromCents, toCents } from "../pricing/pricing.service";
import {
  BOOKED_STATUSES,
  BOOKING_STATUSES,
  LOST_STATUSES,
  type BookingStatus,
} from "./booking.types";

export interface SummaryGroup {
  status: string;
  currencyCode: string;
  count: number;
  amount: string | number | null;
}

const isBooked = (status: string) =>
  BOOKED_STATUSES.includes(status as BookingStatus);

const isLost = (status: string) =>
  LOST_STATUSES.includes(status as BookingStatus);

const countOf = (rows: { count: number }[]) =>
  rows.reduce((sum, r) => sum + r.count, 0);

function perCurrency(rows: Omit<SummaryGroup, "status">[]) {
  const totals = new Map<string, { count: number; cents: number }>();
  for (const r of rows) {
    const t = totals.get(r.currencyCode) ?? { count: 0, cents: 0 };
    totals.set(r.currencyCode, {
      count: t.count + r.count,
      cents: t.cents + toCents(r.amount ?? 0),
    });
  }
  return [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currencyCode, t]) => ({
      currencyCode,
      count: t.count,
      amount: fromCents(t.cents),
    }));
}

// Currencies are never added together: each gets its own total.
export function summarizeBookings(groups: SummaryGroup[]) {
  const booked = groups.filter((g) => isBooked(g.status));
  return {
    totalCount: countOf(groups),
    bookedCount: countOf(booked),
    bookedAmounts: perCurrency(booked),
    byStatus: BOOKING_STATUSES.map((status) => {
      const rows = groups.filter((g) => g.status === status);
      return { status, count: countOf(rows), amounts: perCurrency(rows) };
    }),
  };
}

export interface Pickup {
  pickupAt: Date;
  timezone: string;
  status: string;
  currencyCode: string;
  totalAmount: string | number;
}

// Pick-ups per "YYYY-MM" in each booking's own time zone; empty months in between show as 0.
// Per currency, `count` is every status and `amount` is the booked value only.
export function countByMonth(pickups: Pickup[]) {
  const months = new Map<number, Pickup[]>(); // key: months since year 0
  for (const p of pickups) {
    const { year, month } = localParts(p.pickupAt, p.timezone);
    const key = year * 12 + month - 1;
    const rows = months.get(key);
    if (rows) rows.push(p);
    else months.set(key, [p]);
  }
  if (months.size === 0) return [];
  const first = Math.min(...months.keys());
  const last = Math.max(...months.keys());
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const key = first + i;
    const rows = months.get(key) ?? [];
    const month = String((key % 12) + 1).padStart(2, "0");
    return {
      month: `${Math.floor(key / 12)}-${month}`,
      count: rows.length,
      amounts: perCurrency(
        rows.map((p) => ({
          currencyCode: p.currencyCode,
          count: 1,
          amount: isBooked(p.status) ? p.totalAmount : 0,
        })),
      ),
    };
  });
}

export type LocationGroup = SummaryGroup & { pickupLocationId: string };

// Per pick-up branch and currency: `booked` and `amount` cover booked statuses only.
export function summarizeLocations(
  groups: LocationGroup[],
  locations: { id: string; name: string; city: string }[],
) {
  return locations.flatMap(({ id, name, city }) => {
    const rows = groups.filter((g) => g.pickupLocationId === id);
    if (rows.length === 0) return [];
    const currencies = perCurrency(rows).map(({ currencyCode }) => {
      const own = rows.filter((g) => g.currencyCode === currencyCode);
      const booked = own.filter((g) => isBooked(g.status));
      return {
        currencyCode,
        count: countOf(own),
        booked: countOf(booked),
        lost: countOf(own.filter((g) => isLost(g.status))),
        amount: perCurrency(booked)[0]?.amount ?? "0.00",
      };
    });
    return [{ id, name, city, currencies }];
  });
}
