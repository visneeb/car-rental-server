import { db } from "../../config/database";
import { ApiError, isUniqueViolation } from "../../utils/api-error";
import { audit, type Actor } from "../audit/audit.service";
import { citiesWithCars } from "../cars/car.service";
import type {
  CountryQuery,
  CreateCountryInput,
  CreateLocationInput,
  LocationQuery,
} from "./location.validation";

export async function listCountries({ hasCars }: CountryQuery) {
  const all = await db.orm.public.Country.where({ isActive: true })
    .select("code", "name", "currencyCode", "defaultTimezone")
    .orderBy((c) => c.name.asc())
    .all();
  if (!hasCars) return all;
  const cities = await citiesWithCars();
  return all.flatMap((c) => {
    const own = cities.get(c.code);
    return own ? [{ ...c, cities: [...own].sort() }] : [];
  });
}

export async function createCountry(actor: Actor, input: CreateCountryInput) {
  return db
    .transaction(async (tx) => {
      const t = tx.orm.public;
      const { id } = await t.Country.create(input);
      await audit(t, actor, {
        action: "CREATE",
        entityType: "Country",
        entityId: id,
        after: input,
      });
      return { id };
    })
    .catch((err: unknown) => {
      throw isUniqueViolation(err)
        ? ApiError.conflict("This country already exists", "COUNTRY_EXISTS")
        : err;
    });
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

export async function createLocation(actor: Actor, input: CreateLocationInput) {
  const { countryCode, ...fields } = input;
  return db
    .transaction(async (tx) => {
      const t = tx.orm.public;
      const country = await t.Country.where({
        code: countryCode,
        isActive: true,
      }).first();
      if (!country)
        throw ApiError.badRequest(
          "Country not found",
          { countryCode },
          "COUNTRY_NOT_FOUND",
        );
      const { id } = await t.Location.create({
        ...fields,
        countryId: country.id,
      });
      await audit(t, actor, {
        action: "CREATE",
        entityType: "Location",
        entityId: id,
        after: input as never,
      });
      return { id };
    })
    .catch((err: unknown) => {
      throw isUniqueViolation(err)
        ? ApiError.conflict(
            "This branch code already exists",
            "LOCATION_EXISTS",
          )
        : err;
    });
}
