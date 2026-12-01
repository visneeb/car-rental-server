import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { localParts, zonedTimeToUtc } from "./date-time";

describe("localParts", () => {
  it("reads wall-clock time in the given zone", () => {
    const d = new Date("2027-01-10T23:30:00Z");
    assert.deepEqual(localParts(d, "Asia/Bangkok"), {
      year: 2027, month: 1, day: 11, hour: 6, minute: 30, second: 0,
    });
  });
});

describe("zonedTimeToUtc", () => {
  it("converts a fixed-offset zone", () => {
    assert.equal(zonedTimeToUtc("2027-01-10T10:00", "Asia/Bangkok").toISOString(), "2027-01-10T03:00:00.000Z");
  });

  it("follows daylight saving time", () => {
    // New York is UTC-5 in winter and UTC-4 in summer.
    assert.equal(zonedTimeToUtc("2027-01-10T10:00", "America/New_York").toISOString(), "2027-01-10T15:00:00.000Z");
    assert.equal(zonedTimeToUtc("2027-07-10T10:00", "America/New_York").toISOString(), "2027-07-10T14:00:00.000Z");
  });

  it("round-trips with localParts", () => {
    const utc = zonedTimeToUtc("2027-03-15T09:45", "Australia/Sydney");
    const p = localParts(utc, "Australia/Sydney");
    assert.deepEqual([p.day, p.hour, p.minute], [15, 9, 45]);
  });

  it("rejects text that isn't a date", () => {
    assert.throws(() => zonedTimeToUtc("not-a-date", "Asia/Bangkok"), RangeError);
  });
});
