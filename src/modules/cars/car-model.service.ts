import { db, type Orm } from "../../config/database";
import { ApiError, isUniqueViolation } from "../../utils/api-error";
import { audit, type Actor } from "../audit/audit.service";
import { fromCents, toCents } from "../pricing/pricing.service";
import type {
  CreateCarModelInput,
  RateInput,
  UpdateCarModelInput,
} from "./admin-car.validation";

export const modelNotFound = () =>
  ApiError.notFound("Car model not found", "CAR_MODEL_NOT_FOUND");

const modelExists = (err: unknown) =>
  isUniqueViolation(err)
    ? ApiError.conflict(
        "This brand, model and year already exists",
        "CAR_MODEL_EXISTS",
      )
    : err;

export const byName = (
  a: { brand: string; model: string },
  b: { brand: string; model: string },
) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model);

export const primaryImage = (images: { url: string; isPrimary: boolean }[]) =>
  (images.find((i) => i.isPrimary) ?? images[0])?.url ?? null;

// The rate that is in force now in one currency: the open-ended one.
export const currentRate = (t: Orm, modelId: string, currencyCode: string) =>
  t.CarModelRate.where({ modelId, currencyCode })
    .where((r) => r.effectiveTo.isNull())
    .orderBy((r) => r.effectiveFrom.desc())
    .first();

// Rates are never edited in place (bookings were priced from them): a change closes
// the current rate and opens a new one from the same instant.
async function setRate(
  t: Orm,
  actor: Actor,
  modelId: string,
  input: RateInput,
) {
  const { currencyCode } = input;
  if (!(await t.Country.where({ currencyCode }).first()))
    throw ApiError.badRequest(
      `No country uses ${currencyCode}`,
      { currencyCode },
      "UNKNOWN_CURRENCY",
    );
  const hourly = fromCents(toCents(input.hourlyRate));
  const daily = fromCents(toCents(input.dailyRate));
  const rate = await currentRate(t, modelId, currencyCode);
  if (
    rate &&
    hourly === fromCents(toCents(String(rate.hourlyRate))) &&
    daily === fromCents(toCents(String(rate.dailyRate)))
  )
    return;
  const now = new Date();
  if (rate)
    await t.CarModelRate.where({ id: rate.id }).update({ effectiveTo: now });
  await t.CarModelRate.create({
    modelId,
    currencyCode,
    hourlyRate: hourly,
    dailyRate: daily,
    effectiveFrom: now,
    createdById: actor.id,
  });
}

const withDetails = (t: Orm) =>
  t.CarModel.include("images", (i) =>
    i.orderBy((x) => x.sortOrder.asc()),
  ).include("rates", (r) =>
    r.where((x) => x.effectiveTo.isNull()).orderBy((x) => x.currencyCode.asc()),
  );

type ModelRow = NonNullable<
  Awaited<ReturnType<ReturnType<typeof withDetails>["first"]>>
>;

const toModelDto = ({ images, rates, ...m }: ModelRow) => ({
  ...m,
  imageUrl: primaryImage(images),
  rates: rates.map((r) => ({
    currencyCode: r.currencyCode,
    hourlyRate: String(r.hourlyRate),
    dailyRate: String(r.dailyRate),
  })),
});

export async function listModels() {
  const rows = await withDetails(db.orm.public).all();
  return rows.map(toModelDto).sort((a, b) => byName(a, b) || a.year - b.year);
}

export async function getModel(id: string) {
  const row = await withDetails(db.orm.public).where({ id }).first();
  if (!row) throw modelNotFound();
  return toModelDto(row);
}

export async function createModel(actor: Actor, input: CreateCarModelInput) {
  const { imageUrl, rates, ...fields } = input;
  return db
    .transaction(async (tx) => {
      const t = tx.orm.public;
      const row = await t.CarModel.create({
        ...fields,
        luggageCapacity: fields.luggageCapacity ?? 0,
        features: fields.features ?? [],
        description: fields.description ?? null,
      });
      if (imageUrl)
        await t.CarModelImage.create({
          modelId: row.id,
          url: imageUrl,
          altText: `${fields.brand} ${fields.model}`,
          sortOrder: 0,
          isPrimary: true,
        });
      for (const rate of rates) await setRate(t, actor, row.id, rate);
      await audit(t, actor, {
        action: "CREATE",
        entityType: "CarModel",
        entityId: row.id,
        after: { brand: fields.brand, model: fields.model, year: fields.year },
      });
      return { id: row.id };
    })
    .catch((err: unknown) => {
      throw modelExists(err);
    });
}

export async function updateModel(
  actor: Actor,
  id: string,
  input: UpdateCarModelInput,
) {
  const { imageUrl, rates, ...changes } = input;
  // undefined means "unchanged"; null (clearing a field) is kept.
  const fields = Object.fromEntries(
    Object.entries(changes).filter(([, v]) => v !== undefined),
  );

  return db
    .transaction(async (tx) => {
      const t = tx.orm.public;
      // Locked so two edits can't both open a new rate.
      const model = await t.CarModel.where({ id }).forUpdate().first();
      if (!model) throw modelNotFound();

      if (Object.keys(fields).length > 0)
        await t.CarModel.where({ id }).update(fields);

      if (imageUrl) {
        const primary = await t.CarModelImage.where({
          modelId: id,
          isPrimary: true,
        }).first();
        if (primary)
          await t.CarModelImage.where({ id: primary.id }).update({
            url: imageUrl,
          });
        else
          await t.CarModelImage.create({
            modelId: id,
            url: imageUrl,
            altText: `${changes.brand ?? model.brand} ${changes.model ?? model.model}`,
            sortOrder: 0,
            isPrimary: true,
          });
      }

      for (const rate of rates ?? []) await setRate(t, actor, id, rate);

      const keys = Object.keys(fields) as (keyof typeof model)[];
      await audit(t, actor, {
        action: "UPDATE",
        entityType: "CarModel",
        entityId: id,
        before: Object.fromEntries(keys.map((k) => [k, model[k]])) as never,
        after: { ...fields, ...(rates && { rates }) } as never,
      });
      return { id };
    })
    .catch((err: unknown) => {
      throw modelExists(err);
    });
}
