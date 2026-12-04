// Booking guards the schema format can't declare, so `prisma db init` doesn't create them.
// The database itself then rejects bad bookings, whatever code or SQL writes them.
import type { db } from "../src/config/database";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Safe to run again: each constraint is dropped and re-added.
export async function addBookingConstraints(tx: Tx) {
  const run = (plan: Parameters<Tx["execute"]>[0]) => tx.execute(plan);
  // Lets a GiST index mix plain equality ("carId" =) with range overlap (&&).
  await run(
    tx.raw.sql`CREATE EXTENSION IF NOT EXISTS btree_gist`
      .affectedCount()
      .build(),
  );
  await run(
    tx.raw.sql`ALTER TABLE "public"."bookings"
      DROP CONSTRAINT IF EXISTS "bookings_return_after_pickup",
      ADD CONSTRAINT "bookings_return_after_pickup" CHECK ("returnAt" > "pickupAt")`
      .affectedCount()
      .build(),
  );
  // Back-to-back is allowed. Keep the statuses in sync with BLOCKING_STATUSES in booking.types.ts.
  await run(
    tx.raw.sql`ALTER TABLE "public"."bookings"
      DROP CONSTRAINT IF EXISTS "bookings_no_overlap",
      ADD CONSTRAINT "bookings_no_overlap"
      EXCLUDE USING gist ("carId" WITH =, tstzrange("pickupAt", "returnAt", '[)') WITH &&)
      WHERE (status IN ('PENDING', 'APPROVED', 'IN_PROGRESS'))`
      .affectedCount()
      .build(),
  );
}
