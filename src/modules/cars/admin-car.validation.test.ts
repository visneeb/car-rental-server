import assert from "node:assert/strict";
import { test } from "node:test";
import { createCarModelSchema, createCarSchema } from "./admin-car.validation";

const rate = { currencyCode: "thb", hourlyRate: "150", dailyRate: "1100" };
const model = {
  brand: "Toyota",
  model: "Yaris",
  year: 2024,
  category: "ECONOMY",
  transmission: "AUTOMATIC",
  fuelType: "PETROL",
  seats: 5,
  doors: 4,
  rates: [rate],
};

test("a model needs a price, once per currency", () => {
  assert.equal(createCarModelSchema.parse(model).rates[0]!.currencyCode, "THB");
  assert.equal(
    createCarModelSchema.safeParse({ ...model, rates: [] }).success,
    false,
  );
  assert.equal(
    createCarModelSchema.safeParse({
      ...model,
      rates: [rate, { ...rate, currencyCode: "THB" }],
    }).success,
    false,
  );
});

test("a car refuses model details", () => {
  const car = {
    modelId: "3f2b8a52-6a52-4c7e-9d7e-2b8f6c1a9e11",
    locationId: "3f2b8a52-6a52-4c7e-9d7e-2b8f6c1a9e12",
    licensePlate: "abc 1",
  };
  assert.equal(createCarSchema.parse(car).licensePlate, "ABC 1");
  assert.equal(
    createCarSchema.safeParse({ ...car, brand: "Toyota" }).success,
    false,
  );
});
