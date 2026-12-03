import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BLOCKING_STATUSES,
  BOOKING_STATUSES,
  canTransition,
  timingError,
  type BookingStatus,
} from "./booking.types";

const ALLOWED: [BookingStatus, BookingStatus][] = [
  ["PENDING", "APPROVED"],
  ["PENDING", "REJECTED"],
  ["PENDING", "CANCELLED"],
  ["APPROVED", "IN_PROGRESS"],
  ["APPROVED", "CANCELLED"],
  ["APPROVED", "NO_SHOW"],
  ["IN_PROGRESS", "COMPLETED"],
];

describe("canTransition", () => {
  it("allows exactly the listed transitions", () => {
    for (const from of BOOKING_STATUSES)
      for (const to of BOOKING_STATUSES) {
        const expected = ALLOWED.some(([f, t]) => f === from && t === to);
        assert.equal(canTransition(from, to), expected, `${from} -> ${to}`);
      }
  });

  it("treats final statuses as final", () => {
    for (const s of ["REJECTED", "CANCELLED", "COMPLETED", "NO_SHOW"] as const)
      assert.ok(
        BOOKING_STATUSES.every((to) => !canTransition(s, to)),
        s,
      );
  });

  it("never returns a booking to PENDING", () => {
    assert.ok(
      BOOKING_STATUSES.every((from) => !canTransition(from, "PENDING")),
    );
  });
});

describe("timingError", () => {
  const now = new Date("2026-12-03T10:00:00Z");
  const past = new Date("2026-12-03T09:00:00Z");
  const future = new Date("2026-12-03T11:00:00Z");

  it("blocks approving once the pick-up time has come", () => {
    for (const pickupAt of [past, now])
      assert.equal(
        timingError("APPROVED", pickupAt, now)?.code,
        "BOOKING_OVERDUE",
      );
    assert.equal(timingError("APPROVED", future, now), null);
  });

  it("allows no-show only after the pick-up time", () => {
    assert.equal(
      timingError("NO_SHOW", future, now)?.code,
      "BOOKING_NOT_STARTED",
    );
    assert.equal(timingError("NO_SHOW", past, now), null);
  });

  it("leaves overdue bookings open to rejection and cancellation", () => {
    for (const to of ["REJECTED", "CANCELLED", "IN_PROGRESS"] as const)
      assert.equal(timingError(to, past, now), null, to);
  });
});

describe("BLOCKING_STATUSES", () => {
  it("holds the car only while the booking is still live", () => {
    assert.deepEqual([...BLOCKING_STATUSES].sort(), [
      "APPROVED",
      "IN_PROGRESS",
      "PENDING",
    ]);
  });

  it("is never re-entered from a non-blocking status, so the overlap constraint can't fire on a status change", () => {
    for (const from of BOOKING_STATUSES.filter(
      (s) => !BLOCKING_STATUSES.includes(s),
    ))
      for (const to of BLOCKING_STATUSES)
        assert.equal(canTransition(from, to), false, `${from} -> ${to}`);
  });
});
