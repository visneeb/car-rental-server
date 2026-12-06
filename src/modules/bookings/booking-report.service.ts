import { db } from "../../config/database";
import {
  countByMonth,
  summarizeBookings,
  summarizeLocations,
} from "./booking-report";
import type { BookingReportQuery } from "./booking-report.validation";

export async function getSummary({ from, to }: BookingReportQuery) {
  let query = db.orm.public.Booking.where((b) => b.id.isNotNull());
  if (from) query = query.where((b) => b.pickupAt.gte(from));
  if (to) query = query.where((b) => b.pickupAt.lt(to));
  // shortcut: one row per booking is loaded; group in SQL (in one snapshot transaction) once that gets slow.
  const [bookings, locations] = await Promise.all([
    query
      .select(
        "pickupLocationId",
        "pickupAt",
        "timezone",
        "status",
        "currencyCode",
        "totalAmount",
      )
      .all(),
    db.orm.public.Location.select("id", "name", "city")
      .orderBy([(l) => l.name.asc(), (l) => l.id.asc()])
      .all(),
  ]);
  // Every figure comes from this one read, so they always agree with each other.
  const groups = bookings.map((b) => ({
    ...b,
    count: 1,
    amount: b.totalAmount,
  }));
  return {
    ...summarizeBookings(groups),
    byMonth: countByMonth(bookings),
    byLocation: summarizeLocations(groups, locations),
  };
}
