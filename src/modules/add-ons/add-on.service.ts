import { db, type Orm } from "../../config/database";
import { ApiError, isUniqueViolation } from "../../utils/api-error";
import { audit, type Actor } from "../audit/audit.service";
import { fromCents, toCents } from "../pricing/pricing.service";
import { maxQuantityFor } from "./add-on.types";
import type {
  CreateAddOnInput,
  OfferAddOnInput,
  UpdateAddOnInput,
} from "./add-on.validation";

const addOnNotFound = () =>
  ApiError.notFound("Add-on not found", "ADD_ON_NOT_FOUND");

const toDto = (o: {
  id: string;
  code: string;
  name: string;
  description: string | null;
  inputType: string;
  isActive: boolean;
}) => ({
  id: o.id,
  code: o.code,
  name: o.name,
  description: o.description,
  inputType: o.inputType,
  isActive: o.isActive,
});

const allAddOns = (t: Orm) => t.RentalOption.orderBy((o) => o.name.asc()).all();

export async function listAddOns() {
  return (await allAddOns(db.orm.public)).map(toDto);
}

export async function createAddOn(actor: Actor, input: CreateAddOnInput) {
  return db
    .transaction(async (tx) => {
      const t = tx.orm.public;
      const { id } = await t.RentalOption.create({
        ...input,
        description: input.description ?? null,
      });
      await audit(t, actor, {
        action: "CREATE",
        entityType: "RentalOption",
        entityId: id,
        after: {
          code: input.code,
          name: input.name,
          inputType: input.inputType ?? "QUANTITY",
        },
      });
      return { id };
    })
    .catch((err: unknown) => {
      throw isUniqueViolation(err)
        ? ApiError.conflict("This code is already used", "ADD_ON_EXISTS")
        : err;
    });
}

export async function updateAddOn(
  actor: Actor,
  id: string,
  input: UpdateAddOnInput,
) {
  const changes = Object.fromEntries(
    Object.entries(input).filter(([, v]) => v !== undefined),
  ) as UpdateAddOnInput;

  return db.transaction(async (tx) => {
    const t = tx.orm.public;
    const before = await t.RentalOption.where({ id }).forUpdate().first();
    if (!before) throw addOnNotFound();
    if (Object.keys(changes).length === 0) return { id };
    await t.RentalOption.where({ id }).update(changes);
    await audit(t, actor, {
      action: "UPDATE",
      entityType: "RentalOption",
      entityId: id,
      before: {
        name: before.name,
        description: before.description,
        inputType: before.inputType,
        isActive: before.isActive,
      },
      after: changes,
    });
    return { id };
  });
}

async function findCar(t: Orm, carId: string) {
  const car = await t.Car.where({ id: carId })
    .where((c) => c.deletedAt.isNull())
    .include("location", (l) => l.include("country"))
    .first();
  if (!car) throw ApiError.notFound("Car not found", "CAR_NOT_FOUND");
  return { currencyCode: car.location!.country.currencyCode };
}

/* Every add-on, with this car's offer where it has one in the branch's currency. */
export async function listCarAddOns(carId: string) {
  const t = db.orm.public;
  const { currencyCode } = await findCar(t, carId);
  const [addOns, offers] = await Promise.all([
    allAddOns(t),
    t.CarOption.where({ carId, currencyCode, isActive: true }).all(),
  ]);
  return {
    currencyCode,
    addOns: addOns.map((a) => {
      const o = offers.find((x) => x.optionId === a.id);
      return {
        ...toDto(a),
        offer: o
          ? {
              price: String(o.price),
              pricingUnit: o.pricingUnit,
              maxQuantity: maxQuantityFor(a.inputType, o.maxQuantity),
            }
          : null,
      };
    }),
  };
}

// Past bookings keep their own copy of name and price, so an offer can be edited in place.
export async function offerAddOn(
  actor: Actor,
  carId: string,
  optionId: string,
  input: OfferAddOnInput,
) {
  await db.transaction(async (tx) => {
    const t = tx.orm.public;
    const { currencyCode } = await findCar(t, carId);
    const addOn = await t.RentalOption.where({ id: optionId }).first();
    if (!addOn) throw addOnNotFound();
    if (input.maxQuantity > maxQuantityFor(addOn.inputType, input.maxQuantity))
      throw ApiError.invalidField(
        "body",
        "maxQuantity",
        "A checkbox add-on allows only 1",
      );
    const offer = {
      ...input,
      price: fromCents(toCents(input.price)),
      currencyCode,
      isActive: true,
    };
    const row = await t.CarOption.where({ carId, optionId })
      .forUpdate()
      .first();
    const id = row
      ? row.id
      : (await t.CarOption.create({ carId, optionId, ...offer })).id;
    if (row) await t.CarOption.where({ id }).update(offer);
    await audit(t, actor, {
      action: row ? "UPDATE" : "CREATE",
      entityType: "CarOption",
      entityId: id,
      ...(row && {
        before: {
          price: String(row.price),
          currencyCode: row.currencyCode,
          pricingUnit: row.pricingUnit,
          maxQuantity: row.maxQuantity,
          isActive: row.isActive,
        },
      }),
      after: { carId, optionId, ...offer },
    });
  });
  return listCarAddOns(carId);
}

export async function withdrawAddOn(
  actor: Actor,
  carId: string,
  optionId: string,
) {
  await db.transaction(async (tx) => {
    const t = tx.orm.public;
    await findCar(t, carId);
    const row = await t.CarOption.where({ carId, optionId })
      .forUpdate()
      .first();
    if (!row?.isActive) return; // already not offered
    await t.CarOption.where({ id: row.id }).update({ isActive: false });
    await audit(t, actor, {
      action: "UPDATE",
      entityType: "CarOption",
      entityId: row.id,
      before: { isActive: true },
      after: { isActive: false },
    });
  });
  return listCarAddOns(carId);
}
