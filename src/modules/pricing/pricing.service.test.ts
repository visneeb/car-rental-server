import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  billablePeriod,
  fromCents,
  optionUnits,
  quote,
  toCents,
} from "./pricing.service";

const BKK = "Asia/Bangkok"; // UTC+7, no DST
const at = (local: string) => new Date(`${local}+07:00`);
const period = (pickup: string, ret: string, tz = BKK) =>
  billablePeriod(at(pickup), at(ret), tz);

describe("billablePeriod", () => {
  it("bills short rentals by the started hour", () => {
    assert.deepEqual(period("2027-01-10T10:00", "2027-01-10T13:00"), { days: 0, hours: 3 });
    assert.deepEqual(period("2027-01-10T10:00", "2027-01-10T10:01"), { days: 0, hours: 1 });
  });

  it("bills whole 24h blocks as days", () => {
    assert.deepEqual(period("2027-01-10T10:00", "2027-01-11T10:00"), { days: 1, hours: 0 });
    assert.deepEqual(period("2027-01-10T10:00", "2027-01-11T12:30"), { days: 1, hours: 3 });
  });

  it("turns more than 8 extra hours into a day", () => {
    assert.deepEqual(period("2027-01-10T06:00", "2027-01-10T14:00"), { days: 0, hours: 8 });
    assert.deepEqual(period("2027-01-10T05:00", "2027-01-10T14:00"), { days: 1, hours: 0 });
  });

  it("turns extra hours into a day when the car comes back after 14:00 local", () => {
    assert.deepEqual(period("2027-01-10T10:00", "2027-01-11T14:00"), { days: 1, hours: 4 });
    assert.deepEqual(period("2027-01-10T10:00", "2027-01-11T14:01"), { days: 2, hours: 0 });
  });

  it("does not charge a late day when there are no extra hours", () => {
    assert.deepEqual(period("2027-01-10T15:00", "2027-01-11T15:00"), { days: 1, hours: 0 });
  });

  it("judges 'after 14:00' in the branch's timezone, not UTC", () => {
    const pickup = new Date("2027-01-10T03:00:00Z");
    const ret = new Date("2027-01-11T07:30:00Z"); // 14:30 in Bangkok, 07:30 in UTC
    assert.deepEqual(billablePeriod(pickup, ret, BKK), { days: 2, hours: 0 });
    assert.deepEqual(billablePeriod(pickup, ret, "UTC"), { days: 1, hours: 5 });
  });

  it("rejects an empty or reversed range", () => {
    assert.throws(() => period("2027-01-10T10:00", "2027-01-10T10:00"), RangeError);
    assert.throws(() => period("2027-01-10T10:00", "2027-01-10T09:00"), RangeError);
  });
});

describe("optionUnits", () => {
  it("counts per booking, per started day and per hour", () => {
    const p = { days: 2, hours: 3 };
    assert.equal(optionUnits("PER_BOOKING", p), 1);
    assert.equal(optionUnits("PER_DAY", p), 3);
    assert.equal(optionUnits("PER_DAY", { days: 2, hours: 0 }), 2);
    assert.equal(optionUnits("PER_HOUR", p), 51);
  });
});

describe("quote", () => {
  const rate = { hourlyRate: "250.00", dailyRate: "1900.00" };

  it("adds rental and options into the total", () => {
    const q = quote({ days: 3, hours: 0 }, rate, [
      { carOptionId: "gps", name: "GPS", pricingUnit: "PER_DAY", unitPrice: "100.00", quantity: 1 },
      { carOptionId: "drv", name: "Extra driver", pricingUnit: "PER_BOOKING", unitPrice: "300.00", quantity: 2 },
    ]);
    assert.equal(q.rentalAmount, "5700.00");
    assert.deepEqual(q.options.map((o) => o.totalPrice), ["300.00", "600.00"]);
    assert.equal(q.optionsAmount, "900.00");
    assert.equal(q.totalAmount, "6600.00");
    assert.equal(q.billedDays, 3);
  });

  it("charges days and hours together", () => {
    assert.equal(quote({ days: 1, hours: 3 }, rate, []).totalAmount, "2650.00");
  });

  it("keeps exact cents where floating point would drift", () => {
    // 33.33 * 3 is 99.99000000000001 in floating point.
    const q = quote({ days: 0, hours: 3 }, { hourlyRate: "33.33", dailyRate: "0" }, []);
    assert.equal(q.totalAmount, "99.99");
    assert.equal(fromCents(toCents("0.1") + toCents("0.2")), "0.30");
  });
});
