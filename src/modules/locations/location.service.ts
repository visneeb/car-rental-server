import { db } from "../../config/database";
import type { LocationQuery } from "./location.validation";

export async function listCountries() {
  return db.orm.public.Country.where({ isActive: true })
    .select("code", "name", "currencyCode", "defaultTimezone")
    .orderBy((c) => c.name.asc())
    .all();
}

export async function listLocations({ country }: LocationQuery) {
  let query = db.orm.public.Location.where({ isActive: true }).where((l) =>
    l.country.some((c) => c.isActive.eq(true)),
  );
  if (country)
    query = query.where((l) => l.country.some((c) => c.code.eq(country)));

  const rows = await query
    .include("country")
    .orderBy([(l) => l.city.asc(), (l) => l.name.asc()])
    .all();
  return rows.map(({ country, ...l }) => ({
    id: l.id,
    code: l.code,
    name: l.name,
    city: l.city,
    address: l.address,
    timezone: l.timezone,
    latitude: l.latitude,
    longitude: l.longitude,
    phone: l.phone,
    country: { code: country.code, name: country.name },
  }));
}
