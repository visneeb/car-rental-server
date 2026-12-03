import { and, or } from "@prisma/orm-postgres/orm-client";
import { db, type Orm } from "../../config/database";
import { likeContains } from "../../utils/like";
import { pageMeta } from "../../utils/schemas";
import { ApiError, isUniqueViolation } from "../../utils/api-error";
import { audit, type Actor } from "../audit/audit.service";
import { BLOCKING_STATUSES } from "../bookings/booking.types";
import { fromCents, toCents } from "../pricing/pricing.service";
import type {
  AdminCarQuery,
  CarStatusInput,
  CreateCarInput,
  UpdateCarInput,
} from "./admin-car.validation";

export async function createCar(actor: Actor, input: CreateCarInput) {
  const { imageUrl, hourlyRate, dailyRate, ...car } = input;
  return db
    .transaction(async (tx) => {
      const t = tx.orm.public;
      const location = await t.Location.where({
        id: car.locationId,
        isActive: true,
      })
        .include("country")
        .first();
      if (!location)
        throw ApiError.notFound("Location not found", "LOCATION_NOT_FOUND");

      const row = await t.Car.create({
        ...car,
        luggageCapacity: car.luggageCapacity ?? 0,
        features: car.features ?? [],
        color: car.color ?? null,
        mileageKm: car.mileageKm ?? null,
        description: car.description ?? null,
      });
      if (imageUrl)
        await t.CarImage.create({
          carId: row.id,
          url: imageUrl,
          altText: `${car.brand} ${car.model}`,
          sortOrder: 0,
          isPrimary: true,
        });
      // The rate uses the location's country currency, so the client never picks one.
      await t.CarRate.create({
        carId: row.id,
        currencyCode: location.country.currencyCode,
        hourlyRate: fromCents(toCents(hourlyRate)),
        dailyRate: fromCents(toCents(dailyRate)),
        createdById: actor.id,
      });
      await audit(t, actor, {
        action: "CREATE",
        entityType: "Car",
        entityId: row.id,
        after: {
          brand: car.brand,
          model: car.model,
          licensePlate: car.licensePlate,
          locationId: car.locationId,
        },
      });
      return { id: row.id };
    })
    .catch((err: unknown) => {
      throw plateTaken(err);
    });
}

const notFound = () => ApiError.notFound("Car not found", "CAR_NOT_FOUND");
const plateTaken = (err: unknown) =>
  isUniqueViolation(err)
    ? ApiError.conflict(
        "A car with this licence plate already exists",
        "LICENSE_PLATE_TAKEN",
      )
    : err;

// The rate that is in force now: the open-ended one.
const currentRate = (t: Orm, carId: string) =>
  t.CarRate.where({ carId })
    .where((r) => r.effectiveTo.isNull())
    .orderBy((r) => r.effectiveFrom.desc())
    .first();

export async function getCar(id: string) {
  const t = db.orm.public;
  const car = await t.Car.where({ id })
    .where((c) => c.deletedAt.isNull())
    .include("images", (i) => i.orderBy((x) => x.sortOrder.asc()))
    .first();
  if (!car) throw notFound();
  const rate = await currentRate(t, id);
  const { images, ...fields } = car;
  return {
    ...fields,
    imageUrl: (images.find((i) => i.isPrimary) ?? images[0])?.url ?? null,
    rate: rate && {
      currencyCode: rate.currencyCode,
      hourlyRate: String(rate.hourlyRate),
      dailyRate: String(rate.dailyRate),
    },
  };
}

export async function updateCar(
  actor: Actor,
  id: string,
  input: UpdateCarInput,
) {
  const { imageUrl, hourlyRate, dailyRate, ...changes } = input;
  // undefined means "unchanged"; null (clearing a field) is kept.
  const fields = Object.fromEntries(
    Object.entries(changes).filter(([, v]) => v !== undefined),
  );

  return db
    .transaction(async (tx) => {
      const t = tx.orm.public;
      const car = await t.Car.where({ id })
        .where((c) => c.deletedAt.isNull())
        .first();
      if (!car) throw notFound();

      const location = await t.Location.where({
        id: changes.locationId ?? car.locationId,
        isActive: true,
      })
        .include("country")
        .first();
      if (!location)
        throw ApiError.notFound("Location not found", "LOCATION_NOT_FOUND");

      if (Object.keys(fields).length > 0)
        await t.Car.where({ id }).update(fields);

      if (imageUrl) {
        const primary = await t.CarImage.where({
          carId: id,
          isPrimary: true,
        }).first();
        if (primary)
          await t.CarImage.where({ id: primary.id }).update({ url: imageUrl });
        else
          await t.CarImage.create({
            carId: id,
            url: imageUrl,
            altText: `${changes.brand ?? car.brand} ${changes.model ?? car.model}`,
            sortOrder: 0,
            isPrimary: true,
          });
      }

      // Rates are never edited in place (bookings were priced from them): a change closes
      // the current rate and opens a new one from the same instant.
      const rate = await currentRate(t, id);
      const hourly = fromCents(toCents(hourlyRate ?? String(rate?.hourlyRate)));
      const daily = fromCents(toCents(dailyRate ?? String(rate?.dailyRate)));
      const currency = location.country.currencyCode;
      const rateChanged =
        !rate ||
        hourly !== fromCents(toCents(String(rate.hourlyRate))) ||
        daily !== fromCents(toCents(String(rate.dailyRate))) ||
        currency !== rate.currencyCode;
      if (rateChanged && (hourlyRate || dailyRate || rate)) {
        const now = new Date();
        if (rate)
          await t.CarRate.where({ id: rate.id }).update({ effectiveTo: now });
        await t.CarRate.create({
          carId: id,
          currencyCode: currency,
          hourlyRate: hourly,
          dailyRate: daily,
          effectiveFrom: now,
          createdById: actor.id,
        });
      }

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
      before: {
        brand: car.brand,
        model: car.model,
        licensePlate: car.licensePlate,
      },
    });
  });
}

export async function listCars(q: AdminCarQuery) {
  let query = db.orm.public.Car.where({});
  if (!q.includeDeleted) query = query.where((c) => c.deletedAt.isNull());
  if (q.status) query = query.where({ status: q.status });
  if (q.category) query = query.where({ category: q.category });
  if (q.locationId) query = query.where({ locationId: q.locationId });
  if (q.q) {
    const pattern = likeContains(q.q);
    query = query.where((c) =>
      or(
        c.brand.ilike(pattern),
        c.model.ilike(pattern),
        c.licensePlate.ilike(pattern),
      ),
    );
  }

  const [rows, { total }] = await Promise.all([
    query
      .include("location")
      .include("images", (i) => i.orderBy((x) => x.sortOrder.asc()))
      .orderBy([(c) => c.brand.asc(), (c) => c.model.asc(), (c) => c.id.asc()])
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize)
      .all(),
    query.aggregate((a) => ({ total: a.count() })),
  ]);

  const data = rows.map(({ location, images, ...c }) => ({
    id: c.id,
    brand: c.brand,
    model: c.model,
    year: c.year,
    category: c.category,
    transmission: c.transmission,
    fuelType: c.fuelType,
    seats: c.seats,
    color: c.color,
    licensePlate: c.licensePlate,
    mileageKm: c.mileageKm,
    status: c.status,
    deletedAt: c.deletedAt,
    imageUrl: (images.find((i) => i.isPrimary) ?? images[0])?.url ?? null,
    location: location && {
      id: location.id,
      code: location.code,
      name: location.name,
      city: location.city,
    },
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));
  return { data, meta: pageMeta(q, total) };
}
