import { or } from "@prisma/orm-postgres/orm-client";
import { db } from "../../config/database";
import { likeContains } from "../../utils/like";
import { pageMeta } from "../../utils/schemas";
import type { AdminCarQuery } from "./admin-car.validation";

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
