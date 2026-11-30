import { test } from "node:test";
import assert from "node:assert/strict";
import { billablePeriod, optionUnits, rentalCents } from "./pricing";
import { zonedTimeToUtc } from "../utils/timezone";

const TZ = "Asia/Bangkok";
const period = (from: string, to: string, tz = TZ) => billablePeriod(zonedTimeToUtc(from, tz), zonedTimeToUtc(to, tz), tz);

test("spec examples", () => {
  assert.deepEqual(period("2026-12-01T10:00", "2026-12-01T12:00"), { days: 0, hours: 2 });
  assert.deepEqual(period("2026-12-01T10:00", "2026-12-01T15:00"), { days: 1, hours: 0 });
  assert.deepEqual(period("2026-12-01T10:00", "2026-12-02T11:00"), { days: 1, hours: 1 });
});

test("more than 8 hours is a full day, exactly 8 is not", () => {
  assert.deepEqual(period("2026-12-01T04:00", "2026-12-01T12:00"), { days: 0, hours: 8 });
  assert.deepEqual(period("2026-12-01T04:00", "2026-12-01T13:00"), { days: 1, hours: 0 });
});

test("return at exactly 14:00 is not late; partial hours round up", () => {
  assert.deepEqual(period("2026-12-01T10:00", "2026-12-01T14:00"), { days: 0, hours: 4 });
  assert.deepEqual(period("2026-12-01T10:00", "2026-12-01T11:15"), { days: 0, hours: 2 });
});

test("late return on a multi-day rental adds a day", () => {
  assert.deepEqual(period("2026-12-01T10:00", "2026-12-03T15:00"), { days: 3, hours: 0 });
});

test("14:00 rule uses the branch timezone, not UTC", () => {
  // 15:00 in Los Angeles is 23:00 UTC; 10:00 -> 15:00 LA must be a full day
  assert.deepEqual(period("2026-12-01T10:00", "2026-12-01T15:00", "America/Los_Angeles"), { days: 1, hours: 0 });
  assert.deepEqual(period("2026-12-01T10:00", "2026-12-01T12:00", "America/Los_Angeles"), { days: 0, hours: 2 });
});

test("rejects non-positive ranges", () => {
  assert.throws(() => period("2026-12-01T10:00", "2026-12-01T10:00"));
});

test("amounts and option units", () => {
  assert.equal(rentalCents({ days: 1, hours: 1 }, { hourlyRate: "150.50", dailyRate: "1100.00" }), 125050);
  assert.equal(optionUnits("PER_DAY", { days: 1, hours: 1 }), 2);
  assert.equal(optionUnits("PER_HOUR", { days: 1, hours: 1 }), 25);
  assert.equal(optionUnits("PER_BOOKING", { days: 3, hours: 0 }), 1);
});
