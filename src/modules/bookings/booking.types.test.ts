import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BLOCKING_STATUSES,
  BOOKING_STATUSES,
  canTransition,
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
      assert.ok(BOOKING_STATUSES.every((to) => !canTransition(s, to)), s);
  });

  it("never returns a booking to PENDING", () => {
    assert.ok(BOOKING_STATUSES.every((from) => !canTransition(from, "PENDING")));
  });
});

describe("BLOCKING_STATUSES", () => {
  it("holds the car only while the booking is still live", () => {
    assert.deepEqual([...BLOCKING_STATUSES].sort(), ["APPROVED", "IN_PROGRESS", "PENDING"]);
  });

  it("is never re-entered from a non-blocking status, so the overlap constraint can't fire on a status change", () => {
    for (const from of BOOKING_STATUSES.filter((s) => !BLOCKING_STATUSES.includes(s)))
      for (const to of BLOCKING_STATUSES) assert.equal(canTransition(from, to), false, `${from} -> ${to}`);
  });
});
