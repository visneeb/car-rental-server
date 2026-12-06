import { and, or } from "@prisma/orm-postgres/orm-client";
import { db, type Orm } from "../../config/database";
import { likeContains } from "../../utils/like";
import { pageMeta } from "../../utils/schemas";
import { ApiError, isUniqueViolation } from "../../utils/api-error";
import { audit, type Actor } from "../audit/audit.service";
import { BLOCKING_STATUSES } from "../bookings/booking.types";
import type {
  AdminCarQuery,
  CarStatusInput,
  CreateCarInput,
  UpdateCarInput,
} from "./admin-car.validation";
import {
  byName,
  currentRate,
  modelNotFound,
  primaryImage,
} from "./car-model.service";

const notFound = () => ApiError.notFound("Car not found", "CAR_NOT_FOUND");
const plateTaken = (err: unknown) =>
  isUniqueViolation(err)
    ? ApiError.conflict(
        "A car with this licence plate already exists",
        "LICENSE_PLATE_TAKEN",
      )
    : err;

// A car can only sit at a branch whose currency its model is priced in, so every car is rentable.
async function requirePriced(t: Orm, modelId: string, locationId: string) {
  const location = await t.Location.where({ id: locationId, isActive: true })
    .include("country")
    .first();
  if (!location)
    throw ApiError.notFound("Location not found", "LOCATION_NOT_FOUND");
  if (!(await t.CarModel.where({ id: modelId }).first())) throw modelNotFound();
  const { currencyCode } = location.country;
  if (!(await currentRate(t, modelId, currencyCode)))
    throw ApiError.conflict(
      `This model has no price in ${currencyCode} yet`,
      "CAR_MODEL_NOT_PRICED",
    );
}

export async function createCar(actor: Actor, input: CreateCarInput) {
  return db
    .transaction(async (tx) => {
      const t = tx.orm.public;
      await requirePriced(t, input.modelId, input.locationId);
      const row = await t.Car.create({
        ...input,
        color: input.color ?? null,
        mileageKm: input.mileageKm ?? null,
      });
      await audit(t, actor, {
        action: "CREATE",
        entityType: "Car",
        entityId: row.id,
        after: {
          modelId: input.modelId,
          licensePlate: input.licensePlate,
          locationId: input.locationId,
        },
      });
      return { id: row.id };
    })
    .catch((err: unknown) => {
      throw plateTaken(err);
    });
}

const withModel = (t: Orm) =>
  t.Car.include("location", (l) => l.include("country")).include(
    "carModel",
    (m) =>
      m
        .include("images", (i) => i.orderBy((x) => x.sortOrder.asc()))
        .include("rates", (r) => r.where((x) => x.effectiveTo.isNull())),
  );

type CarRow = NonNullable<
  Awaited<ReturnType<ReturnType<typeof withModel>["first"]>>
>;

// A car and its model's shared fields as one flat object.
function toAdminCar({ location, carModel, ...car }: CarRow) {
  const { id, createdAt, updatedAt, images, rates, ...shared } = carModel!;
  const rate = rates.find(
    (r) => r.currencyCode === location!.country.currencyCode,
  );
  return {
    ...shared,
    ...car,
    imageUrl: primaryImage(images),
    rate: rate
      ? {
          currencyCode: rate.currencyCode,
          hourlyRate: String(rate.hourlyRate),
          dailyRate: String(rate.dailyRate),
        }
      : null,
    location: {
      id: location!.id,
      code: location!.code,
      name: location!.name,
      city: location!.city,
    },
  };
}

export async function getCar(id: string) {
  const car = await withModel(db.orm.public)
    .where({ id })
    .where((c) => c.deletedAt.isNull())
    .first();
  if (!car) throw notFound();
  return toAdminCar(car);
}

export async function updateCar(
  actor: Actor,
  id: string,
  input: UpdateCarInput,
) {
  // undefined means "unchanged"; null (clearing a field) is kept.
  const fields = Object.fromEntries(
    Object.entries(input).filter(([, v]) => v !== undefined),
  );

  return db
    .transaction(async (tx) => {
      const t = tx.orm.public;
      const car = await t.Car.where({ id })
        .where((c) => c.deletedAt.isNull())
        .first();
      if (!car) throw notFound();

      if (input.modelId || input.locationId)
        await requirePriced(
          t,
          input.modelId ?? car.modelId,
          input.locationId ?? car.locationId,
        );
      if (Object.keys(fields).length > 0)
        await t.Car.where({ id }).update(fields);

      const keys = Object.keys(fields) as (keyof typeof car)[];
      await audit(t, actor, {
        action: "UPDATE",
        entityType: "Car",
        entityId: id,
        before: Object.fromEntries(keys.map((k) => [k, car[k]])) as never,
        after: fields as never,
      });
      return { id };
    })
    .catch((err: unknown) => {
      throw plateTaken(err);
    });
}

export async function updateStatus(
  actor: Actor,
  id: string,
  { status }: CarStatusInput,
) {
  return db.transaction(async (tx) => {
    const t = tx.orm.public;
    const car = await t.Car.where({ id })
      .where((c) => c.deletedAt.isNull())
      .first();
    if (!car) throw notFound();
    // shortcut: existing bookings are left alone when a car goes to maintenance/retired; staff handle those by hand.
    await t.Car.where({ id }).update({ status });
    await audit(t, actor, {
      action: "UPDATE",
      entityType: "Car",
      entityId: id,
      before: { status: car.status },
      after: { status },
    });
    return { id, status };
  });
}

// Soft delete: bookings keep pointing at the car, it just disappears from every list.
export async function deleteCar(actor: Actor, id: string) {
  return db.transaction(async (tx) => {
    const t = tx.orm.public;
    const car = await t.Car.where({ id })
      .where((c) => c.deletedAt.isNull())
      .first();
    if (!car) throw notFound();

    const now = new Date();
    const open = await t.Booking.where({ carId: id })
      .where((b) => and(b.status.in(BLOCKING_STATUSES), b.returnAt.gt(now)))
      .first();
    if (open)
      throw ApiError.conflict(
        "This car has active or upcoming bookings; cancel or finish them first",
        "CAR_HAS_BOOKINGS",
      );

    await t.Car.where({ id }).update({ deletedAt: now, status: "RETIRED" });
    await audit(t, actor, {
      action: "DELETE",
      entityType: "Car",
      entityId: id,
      before: { modelId: car.modelId, licensePlate: car.licensePlate },
    });
  });
}

export async function listCars(q: AdminCarQuery) {
  let query = withModel(db.orm.public);
  if (!q.includeDeleted) query = query.where((c) => c.deletedAt.isNull());
  if (q.status) query = query.where({ status: q.status });
  if (q.category)
    query = query.where((c) =>
      c.carModel.some((m) => m.category.eq(q.category!)),
    );
  if (q.locationId) query = query.where({ locationId: q.locationId });
  if (q.q) {
    const pattern = likeContains(q.q);
    query = query.where((c) =>
      or(
        c.licensePlate.ilike(pattern),
        c.carModel.some((m) =>
          or(m.brand.ilike(pattern), m.model.ilike(pattern)),
        ),
      ),
    );
  }

  // shortcut: sorted and paged in memory because brand lives on the related model;
  // move to SQL when the fleet reaches thousands of cars.
  const rows = (await query.all())
    .map(toAdminCar)
    .sort((a, b) => byName(a, b) || a.id.localeCompare(b.id));
  const start = (q.page - 1) * q.pageSize;
  return {
    data: rows.slice(start, start + q.pageSize),
    meta: pageMeta(q, rows.length),
  };
}
