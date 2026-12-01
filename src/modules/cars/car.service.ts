import { and, or } from "@prisma/orm-postgres/orm-client";
import { db } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import { pageMeta } from "../../utils/schemas";
import { BLOCKING_STATUSES } from "../bookings/booking.types";
import type { CarQuery } from "./car.validation";

/* Cars a customer can rent at `at`: live, available, at an active branch, and priced. */
const rentable = (at: Date) =>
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
      c.rates.some((r) =>
        and(
          r.effectiveFrom.lte(at),
          or(r.effectiveTo.isNull(), r.effectiveTo.gt(at)),
        ),
      ),
    ),
  );

const withSummary = (query: ReturnType<typeof rentable>, at: Date) =>
  query
    .include("location", (l) => l.include("country"))
    .include("images", (i) => i.orderBy((x) => x.sortOrder.asc()))
    .include("rates", (r) =>
      r
        .where((x) =>
          and(
            x.effectiveFrom.lte(at),
            or(x.effectiveTo.isNull(), x.effectiveTo.gt(at)),
          ),
        )
        .orderBy((x) => x.effectiveFrom.desc())
        .limit(1),
    );

type CarRow = NonNullable<
  Awaited<ReturnType<ReturnType<typeof withSummary>["first"]>>
>;

// Public view: no licence plate, mileage or internal status.
const toCarSummary = ({ location, images, rates, ...c }: CarRow) => ({
  id: c.id,
  brand: c.brand,
  model: c.model,
  year: c.year,
  category: c.category,
  transmission: c.transmission,
  fuelType: c.fuelType,
  seats: c.seats,
  doors: c.doors,
  luggageCapacity: c.luggageCapacity,
  color: c.color,
  features: c.features,
  imageUrl: (images.find((i) => i.isPrimary) ?? images[0])?.url ?? null,
  // rentable() guarantees a location and a current rate.
  location: {
    id: location!.id,
    code: location!.code,
    name: location!.name,
    city: location!.city,
    timezone: location!.timezone,
    country: { code: location!.country.code, name: location!.country.name },
  },
  rate: {
    currencyCode: rates[0]!.currencyCode,
    hourlyRate: rates[0]!.hourlyRate,
    dailyRate: rates[0]!.dailyRate,
  },
});

export async function listCars(q: CarQuery) {
  const at = q.pickupAt ?? new Date();
  let query = rentable(at);
  if (q.country)
    query = query.where((c) =>
      c.location.some((l) => l.country.some((co) => co.code.eq(q.country!))),
    );
  if (q.locationId) query = query.where({ locationId: q.locationId });
  if (q.category) query = query.where({ category: q.category });
  if (q.transmission) query = query.where({ transmission: q.transmission });
  if (q.minSeats) query = query.where((c) => c.seats.gte(q.minSeats!));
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

  const [rows, { total }] = await Promise.all([
    withSummary(query, at)
      .orderBy([(c) => c.brand.asc(), (c) => c.model.asc(), (c) => c.id.asc()])
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize)
      .all(),
    query.aggregate((a) => ({ total: a.count() })),
  ]);
  return { data: rows.map(toCarSummary), meta: pageMeta(q, total) };
}

export async function getCar(id: string) {
  const at = new Date();
  const car = await withSummary(rentable(at).where({ id }), at)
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
  if (!car) throw ApiError.notFound("Car not found", "CAR_NOT_FOUND");

  const { options, ...summary } = car;
  return {
    ...toCarSummary(summary),
    description: car.description,
    images: car.images.map((i) => ({ url: i.url, altText: i.altText })),
    options: options.map((o) => ({
      carOptionId: o.id,
      code: o.option!.code,
      name: o.option!.name,
      description: o.option!.description,
      pricingUnit: o.pricingUnit,
      price: o.price,
      currencyCode: o.currencyCode,
      maxQuantity: o.maxQuantity,
    })),
  };
}
