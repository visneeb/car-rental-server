import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adminStatusSchema } from "./admin-booking.validation";
import { createBookingSchema, customerStatusSchema, quoteSchema } from "./booking.validation";

const DAY = 24 * 60 * 60 * 1000;
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString();
const uuid = "6bcdbbe0-3fa2-4241-85a9-810f185b1b94";

const issues = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  r.error?.issues.map((i) => `${i.path.join(".")}: ${i.message}`) ?? [];

describe("quoteSchema", () => {
  it("accepts a valid future rental and defaults options to none", () => {
    const r = quoteSchema.safeParse({ pickupAt: inDays(1), returnAt: inDays(3) });
    assert.ok(r.success, issues(r).join());
    assert.ok(r.data.pickupAt instanceof Date);
    assert.deepEqual(r.data.options, []);
  });

  it("rejects a pick-up in the past", () => {
    const r = quoteSchema.safeParse({ pickupAt: inDays(-1), returnAt: inDays(1) });
    assert.deepEqual(issues(r), ["pickupAt: Pick-up must be in the future"]);
  });

  it("rejects a return before pick-up and rentals over 30 days", () => {
    assert.deepEqual(issues(quoteSchema.safeParse({ pickupAt: inDays(3), returnAt: inDays(2) })), [
      "returnAt: Return must be after pick-up",
    ]);
    assert.deepEqual(issues(quoteSchema.safeParse({ pickupAt: inDays(1), returnAt: inDays(32) })), [
      "returnAt: A rental may last at most 30 days",
    ]);
  });

  it("rejects times without a timezone offset", () => {
    const r = quoteSchema.safeParse({ pickupAt: "2027-01-10T10:00:00", returnAt: inDays(3) });
    assert.equal(r.success, false);
  });

  it("rejects the same option twice", () => {
    const opt = { carOptionId: uuid, quantity: 1 };
    const r = quoteSchema.safeParse({ pickupAt: inDays(1), returnAt: inDays(2), options: [opt, opt] });
    assert.deepEqual(issues(r), ["options: Each option may appear only once"]);
  });
});

describe("createBookingSchema", () => {
  it("refuses client-sent prices and statuses", () => {
    for (const extra of [{ totalAmount: "1.00" }, { status: "APPROVED" }, { userId: uuid }]) {
      const r = createBookingSchema.safeParse({ carId: uuid, pickupAt: inDays(1), returnAt: inDays(2), ...extra });
      assert.equal(r.success, false, JSON.stringify(extra));
    }
  });
});

describe("customerStatusSchema", () => {
  it("only lets a customer cancel", () => {
    assert.ok(customerStatusSchema.safeParse({ status: "CANCELLED" }).success);
    assert.equal(customerStatusSchema.safeParse({ status: "APPROVED" }).success, false);
  });
});

describe("adminStatusSchema", () => {
  it("requires a reason to reject or cancel", () => {
    for (const status of ["REJECTED", "CANCELLED"]) {
      assert.deepEqual(issues(adminStatusSchema.safeParse({ status })), [
        "reason: A reason is required to reject or cancel",
      ]);
      assert.ok(adminStatusSchema.safeParse({ status, reason: "car broke down" }).success);
    }
    assert.ok(adminStatusSchema.safeParse({ status: "APPROVED" }).success);
  });

  it("never allows PENDING as a target", () => {
    assert.equal(adminStatusSchema.safeParse({ status: "PENDING" }).success, false);
  });
});
