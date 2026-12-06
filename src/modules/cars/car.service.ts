import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import { pageMeta } from "../../utils/schemas";
import { maxQuantityFor } from "../add-ons/add-on.types";
import { BLOCKING_STATUSES } from "../bookings/booking.types";
import type { CarQuery } from "./car.validation";
import { byName, primaryImage } from "./car-model.service";

/* Cars a customer could rent: live, available, at an active branch. Pricing is checked in toCarSummary. */
const rentable = () =>
  db.orm.public.Car.where((c) =>
    and(
      c.deletedAt.isNull(),
      c.status.eq("AVAILABLE"),
      c.location.some((l) =>
        and(
          l.isActive.eq(true),
          l.country.some((co) => co.isActive.eq(true)),
        ),
      ),
    ),
  );

const withSummary = (query: ReturnType<typeof rentable>, at: Date) =>
  query
    .include("location", (l) => l.include("country"))
    .include("carModel", (m) =>
      m
        .include("images", (i) => i.orderBy((x) => x.sortOrder.asc()))
        .include("rates", (r) =>
          r
            .where((x) =>
              and(
                x.effectiveFrom.lte(at),
                or(x.effectiveTo.isNull(), x.effectiveTo.gt(at)),
              ),
            )
            .orderBy((x) => x.effectiveFrom.desc()),
        ),
    );

type CarRow = NonNullable<
  Awaited<ReturnType<ReturnType<typeof withSummary>["first"]>>
>;

// Public view: no licence plate, mileage or internal status.
// null when the model has no price in the branch's currency at that time.
function toCarSummary({ location, carModel, ...car }: CarRow) {
  const m = carModel!;
  const rate = m.rates.find(
    (r) => r.currencyCode === location!.country.currencyCode,
  );
  if (!rate) return null;
  return {
    id: car.id,
    modelId: m.id,
    brand: m.brand,
    model: m.model,
    year: m.year,
    category: m.category,
    transmission: m.transmission,
    fuelType: m.fuelType,
    seats: m.seats,
    doors: m.doors,
    luggageCapacity: m.luggageCapacity,
    color: car.color,
    features: m.features,
    imageUrl: primaryImage(m.images),
    location: {
      id: location!.id,
      code: location!.code,
      name: location!.name,
      city: location!.city,
      timezone: location!.timezone,
      country: { code: location!.country.code, name: location!.country.name },
    },
    rate: {
      currencyCode: rate.currencyCode,
      hourlyRate: rate.hourlyRate,
      dailyRate: rate.dailyRate,
    },
  };
}

// The same rules as the public list, so a country is offered only if it will show a car.
// shortcut: loads every rentable car; query countries directly when the fleet reaches thousands.
export async function citiesWithCars() {
  const rows = await withSummary(rentable(), new Date()).all();
  const byCountry = new Map<string, Set<string>>();
  for (const row of rows) {
    const location = toCarSummary(row)?.location;
    if (!location) continue;
    const cities = byCountry.get(location.country.code) ?? new Set<string>();
    byCountry.set(location.country.code, cities.add(location.city));
  }
  return byCountry;
}

export async function listCars(q: CarQuery) {
  const at = q.pickupAt ?? new Date();
  let query = rentable();
  if (q.country)
    query = query.where((c) =>
      c.location.some((l) => l.country.some((co) => co.code.eq(q.country!))),
    );
  const { city } = q;
  if (city) query = query.where((c) => c.location.some((l) => l.city.eq(city)));
  if (q.locationId) query = query.where({ locationId: q.locationId });
  const { category, transmission, minSeats } = q;
  if (category)
    query = query.where((c) => c.carModel.some((m) => m.category.eq(category)));
  if (transmission)
    query = query.where((c) =>
      c.carModel.some((m) => m.transmission.eq(transmission)),
    );
  if (minSeats)
    query = query.where((c) => c.carModel.some((m) => m.seats.gte(minSeats)));
  if (q.pickupAt && q.returnAt) {
    const { pickupAt, returnAt } = q;
    query = query.where((c) =>
      c.bookings.none((b) =>
        and(
          b.status.in(BLOCKING_STATUSES),
          b.pickupAt.lt(returnAt),
          b.returnAt.gt(pickupAt),
        ),
      ),
    );
  }

  // shortcut: sorted and paged in memory because brand and price live on the related model;
  // move to SQL when the fleet reaches thousands of cars.
  const rows = (await withSummary(query, at).all())
    .map(toCarSummary)
    .filter((c) => c !== null)
    .sort((a, b) => byName(a, b) || a.id.localeCompare(b.id));
  const start = (q.page - 1) * q.pageSize;
  return {
    data: rows.slice(start, start + q.pageSize),
    meta: pageMeta(q, rows.length),
  };
}

export async function getCar(id: string) {
  const at = new Date();
  const car = await withSummary(rentable().where({ id }), at)
    .include("options", (o) =>
      o
        .where((x) =>
          and(
            x.isActive.eq(true),
            x.option.some((ro) => ro.isActive.eq(true)),
          ),
        )
        .include("option"),
    )
    .first();
  const summary = car && toCarSummary(car);
  if (!car || !summary)
    throw ApiError.notFound("Car not found", "CAR_NOT_FOUND");

  // An offer priced in another currency (the car changed branch) cannot be booked, so hide it.
  const options = car.options.filter(
    (o) => o.currencyCode === summary.rate.currencyCode,
  );
  return {
    ...summary,
    description: car.carModel!.description,
    images: car.carModel!.images.map((i) => ({
      url: i.url,
      altText: i.altText,
    })),
    options: options.map((o) => ({
      carOptionId: o.id,
      code: o.option!.code,
      name: o.option!.name,
      description: o.option!.description,
      inputType: o.option!.inputType,
      pricingUnit: o.pricingUnit,
      price: o.price,
      currencyCode: o.currencyCode,
      maxQuantity: maxQuantityFor(o.option!.inputType, o.maxQuantity),
    })),
  };
}
