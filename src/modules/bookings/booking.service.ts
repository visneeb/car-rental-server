import { randomInt } from "node:crypto";
import { and, or } from "@prisma/orm-postgres/orm-client";
import { db, type Orm } from "../../config/database";
import { ApiError, isExclusionViolation } from "../../utils/api-error";
import { pageMeta } from "../../utils/schemas";
import { maxQuantityFor } from "../add-ons/add-on.types";
import { assertCanSignIn } from "../auth/auth.service";
import {
  billablePeriod,
  MAX_AMOUNT_CENTS,
  quote,
  toCents,
} from "../pricing/pricing.service";
import {
  BLOCKING_STATUSES,
  canTransition,
  MAX_PENDING_BOOKINGS,
  PENDING_TTL_HOURS,
  type BookingStatus,
} from "./booking.types";
import type {
  BookingQuery,
  CreateBookingInput,
  CustomerStatusInput,
  QuoteInput,
} from "./booking.validation";

/* Prices a rental and checks the car is free. Reads only, so it serves both quotes and bookings. */
async function priceRental(t: Orm, carId: string, input: QuoteInput) {
  const { pickupAt, returnAt } = input;

  const car = await t.Car.where({ id: carId })
    .where((c) => c.deletedAt.isNull())
    .include("location", (l) => l.include("country"))
    .first();
  const location = car?.location;
  if (!car || !location)
    throw ApiError.notFound("Car not found", "CAR_NOT_FOUND");
  if (
    car.status !== "AVAILABLE" ||
    !location.isActive ||
    !location.country.isActive
  )
    throw ApiError.conflict(
      "This car is not available for rent",
      "CAR_UNAVAILABLE",
    );

  let returnLocation = location;
  if (input.returnLocationId && input.returnLocationId !== car.locationId) {
    const loc = await t.Location.where({
      id: input.returnLocationId,
      isActive: true,
    })
      .include("country")
      .first();
    if (!loc || loc.countryId !== location.countryId)
      throw ApiError.badRequest(
        "Return location must be an active branch in the same country",
        undefined,
        "INVALID_RETURN_LOCATION",
      );
    returnLocation = loc;
  }

  // The rate in effect at pick-up, so scheduled price changes apply to future rentals.
  const rate = await t.CarModelRate.where({
    modelId: car.modelId,
    currencyCode: location.country.currencyCode,
  })
    .where((r) =>
      and(
        r.effectiveFrom.lte(pickupAt),
        or(r.effectiveTo.isNull(), r.effectiveTo.gt(pickupAt)),
      ),
    )
    .orderBy((r) => r.effectiveFrom.desc())
    .first();
  if (!rate)
    throw ApiError.conflict(
      "This car has no price for the selected dates",
      "CAR_NOT_PRICED",
    );

  const ids = input.options.map((o) => o.carOptionId);
  const offered = ids.length
    ? await t.CarOption.where({ carId, isActive: true })
        .where((o) => o.id.in(ids))
        .include("option")
        .all()
    : [];
  const options = input.options.map(({ carOptionId, quantity }) => {
    const o = offered.find((x) => x.id === carOptionId);
    if (!o || !o.option.isActive || o.currencyCode !== rate.currencyCode)
      throw ApiError.badRequest(
        "This car does not offer one of the selected options",
        { carOptionId },
        "INVALID_OPTION",
      );
    const max = maxQuantityFor(o.option.inputType, o.maxQuantity);
    if (quantity > max)
      throw ApiError.badRequest(
        `At most ${max} of ${o.option.name} allowed`,
        { carOptionId },
        "INVALID_OPTION",
      );
    return {
      carOptionId,
      name: o.option.name,
      inputType: o.option.inputType,
      pricingUnit: o.pricingUnit,
      unitPrice: o.price,
      quantity,
    };
  });

  const overlapping = await t.Booking.where({ carId })
    .where((b) =>
      and(
        b.status.in(BLOCKING_STATUSES),
        b.pickupAt.lt(returnAt),
        b.returnAt.gt(pickupAt),
      ),
    )
    .select("id")
    .first();

  const timezone = location.timezone;
  const price = quote(
    billablePeriod(pickupAt, returnAt, timezone),
    rate,
    options,
  );
  // Every other amount is part of the total, so this covers them all.
  if (toCents(price.totalAmount) > MAX_AMOUNT_CENTS)
    throw ApiError.conflict(
      "The total is too large to book; choose fewer add-ons or a shorter period",
      "AMOUNT_TOO_LARGE",
    );
  return {
    car,
    pickupLocation: location,
    returnLocation,
    timezone,
    currencyCode: rate.currencyCode,
    available: !overlapping,
    price,
  };
}

const branch = (l: {
  id: string;
  code: string;
  name: string;
  city: string;
}) => ({
  id: l.id,
  code: l.code,
  name: l.name,
  city: l.city,
});

export async function quoteRental(carId: string, input: QuoteInput) {
  const p = await priceRental(db.orm.public, carId, input);
  return {
    carId,
    available: p.available,
    pickupAt: input.pickupAt,
    returnAt: input.returnAt,
    timezone: p.timezone,
    pickupLocation: branch(p.pickupLocation),
    returnLocation: branch(p.returnLocation),
    currencyCode: p.currencyCode,
    ...p.price,
  };
}

// "BK-2612-7F3K9Q": year+month, then 6 chars without look-alikes (0/O, 1/I).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newBookingNumber(now = new Date()) {
  const yymm = now.toISOString().slice(2, 7).replace("-", "");
  const suffix = Array.from(
    { length: 6 },
    () => ALPHABET[randomInt(ALPHABET.length)],
  ).join("");
  return `BK-${yymm}-${suffix}`;
}

const alreadyBooked = () =>
  ApiError.conflict(
    "This car is already booked for the selected dates",
    "CAR_ALREADY_BOOKED",
  );

/* Books inside the caller's transaction and returns the booking id. */
export async function insertBooking(
  t: Orm,
  userId: string,
  input: CreateBookingInput,
) {
  // Locking the car serializes bookings for it, so two requests can't both pass the overlap check.
  const locked = await t.Car.where({ id: input.carId })
    .select("id")
    .forUpdate()
    .first();
  if (!locked) throw ApiError.notFound("Car not found", "CAR_NOT_FOUND");

  const p = await priceRental(t, input.carId, input);
  if (!p.available) throw alreadyBooked();

  // An access token outlives a suspension or deletion, so check now; the lock serializes with those changes.
  await t.User.where({ id: userId }).select("id").forUpdate().first();
  const user = await t.User.where({ id: userId }).include("profile").first();
  if (!user?.profile)
    throw ApiError.notFound("User profile not found", "USER_NOT_FOUND");
  assertCanSignIn(user);
  // The user lock above keeps parallel requests from all passing this count.
  const { total: pending } = await t.Booking.where({
    userId,
    status: "PENDING",
  }).aggregate((a) => ({ total: a.count() }));
  if (pending >= MAX_PENDING_BOOKINGS)
    throw ApiError.conflict(
      `You already have ${MAX_PENDING_BOOKINGS} bookings waiting for approval; wait for a reply or cancel one`,
      "TOO_MANY_PENDING_BOOKINGS",
    );

  const { options, ...price } = p.price;
  // shortcut: a booking-number collision (~1 in 10^9 per month) surfaces as a 500; add a retry if volume grows.
  const booking = await t.Booking.create({
    bookingNumber: newBookingNumber(),
    userId,
    carId: input.carId,
    pickupLocationId: p.car.locationId,
    returnLocationId: p.returnLocation.id,
    pickupAt: input.pickupAt,
    returnAt: input.returnAt,
    timezone: p.timezone,
    customerName: `${user.profile.firstName} ${user.profile.lastName}`,
    customerEmail: user.email,
    customerPhone: user.profile.phone,
    driverLicenseNumber: input.driverLicenseNumber ?? null,
    driverLicenseCountry: input.driverLicenseCountry ?? null,
    status: "PENDING",
    currencyCode: p.currencyCode,
    ...price,
    customerNote: input.customerNote ?? null,
  });
  for (const line of options)
    await t.BookingOption.create({ bookingId: booking.id, ...line });
  await t.BookingStatusHistory.create({
    bookingId: booking.id,
    fromStatus: null,
    toStatus: "PENDING",
    changedById: userId,
  });
  return booking.id;
}

// Backstop: the bookings_no_overlap constraint caught an overlap the car lock missed.
export const asAlreadyBooked = (err: unknown) =>
  isExclusionViolation(err, "bookings_no_overlap") ? alreadyBooked() : err;

export async function createBooking(userId: string, input: CreateBookingInput) {
  const id = await db
    .transaction((tx) => insertBooking(tx.orm.public, userId, input))
    .catch((err: unknown) => {
      throw asAlreadyBooked(err);
    });
  return getBooking(userId, id);
}

export const withDetails = (t: Orm) =>
  t.Booking.include("car", (c) =>
    c.include("carModel", (m) =>
      m.include("images", (i) => i.where({ isPrimary: true }).limit(1)),
    ),
  )
    .include("pickupLocation")
    .include("returnLocation")
    .include("options");

export type BookingRow = NonNullable<
  Awaited<ReturnType<ReturnType<typeof withDetails>["first"]>>
>;

// What a customer may see: no admin note or reviewer.
export const toBookingDto = ({ car, ...b }: BookingRow) => ({
  id: b.id,
  bookingNumber: b.bookingNumber,
  status: b.status,
  // carId is a required FK with ON DELETE RESTRICT (cars are soft-deleted), so it is always loaded.
  car: {
    id: car!.id,
    brand: car!.carModel!.brand,
    model: car!.carModel!.model,
    imageUrl: car!.carModel!.images[0]?.url ?? null,
  },
  pickupLocation: branch(b.pickupLocation),
  returnLocation: branch(b.returnLocation),
  pickupAt: b.pickupAt,
  returnAt: b.returnAt,
  timezone: b.timezone,
  driverLicenseNumber: b.driverLicenseNumber,
  driverLicenseCountry: b.driverLicenseCountry,
  currencyCode: b.currencyCode,
  hourlyRate: b.hourlyRate,
  dailyRate: b.dailyRate,
  billedDays: b.billedDays,
  billedHours: b.billedHours,
  options: b.options.map((o) => ({
    carOptionId: o.carOptionId, // null once the offer is gone; the rest is the saved copy
    name: o.name,
    inputType: o.inputType,
    pricingUnit: o.pricingUnit,
    unitPrice: o.unitPrice,
    quantity: o.quantity,
    totalPrice: o.totalPrice,
  })),
  rentalAmount: b.rentalAmount,
  optionsAmount: b.optionsAmount,
  discountAmount: b.discountAmount,
  taxAmount: b.taxAmount,
  totalAmount: b.totalAmount,
  actualReturnAt: b.actualReturnAt,
  lateFee: b.lateFee,
  customerNote: b.customerNote,
  rejectionReason: b.rejectionReason,
  cancellationReason: b.cancellationReason,
  cancelledAt: b.cancelledAt,
  createdAt: b.createdAt,
});

export async function getBooking(
  userId: string,
  id: string,
  t: Orm = db.orm.public,
) {
  // Scoped to the owner: someone else's booking is a 404, not a 403, so ids can't be probed.
  const b = await withDetails(t).where({ id, userId }).first();
  if (!b) throw ApiError.notFound("Booking not found", "BOOKING_NOT_FOUND");
  return toBookingDto(b);
}

export async function listBookings(userId: string, q: BookingQuery) {
  const filter = q.status ? { userId, status: q.status } : { userId };
  const [rows, { total }] = await Promise.all([
    withDetails(db.orm.public)
      .where(filter)
      .orderBy([(b) => b.createdAt.desc(), (b) => b.id.desc()])
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize)
      .all(),
    db.orm.public.Booking.where(filter).aggregate((a) => ({
      total: a.count(),
    })),
  ]);
  return { data: rows.map(toBookingDto), meta: pageMeta(q, total) };
}

/* Cancels bookings nobody approved in time, which frees their cars. */
export async function expirePendingBookings(now = new Date()) {
  const cutoff = new Date(now.getTime() - PENDING_TTL_HOURS * 60 * 60 * 1000);
  const stale = await db.orm.public.Booking.where({ status: "PENDING" })
    .where((b) => b.createdAt.lt(cutoff))
    .select("id")
    .all();
  const reason = `Not approved within ${PENDING_TTL_HOURS} hours`;
  for (const { id } of stale)
    await db.transaction(async (tx) => {
      const t = tx.orm.public;
      const b = await t.Booking.where({ id }).forUpdate().first();
      if (b?.status !== "PENDING") return; // staff or the customer got there first
      await t.Booking.where({ id }).update({
        status: "CANCELLED",
        cancelledAt: now,
        cancellationReason: reason,
      });
      await t.BookingStatusHistory.create({
        bookingId: id,
        fromStatus: "PENDING",
        toStatus: "CANCELLED",
        changedById: null,
        reason,
      });
    });
}

export async function updateStatusAsCustomer(
  userId: string,
  id: string,
  input: CustomerStatusInput,
) {
  await db.transaction(async (tx) => {
    const t = tx.orm.public;
    const b = await t.Booking.where({ id, userId }).forUpdate().first();
    if (!b) throw ApiError.notFound("Booking not found", "BOOKING_NOT_FOUND");
    if (!canTransition(b.status as BookingStatus, input.status))
      throw ApiError.conflict(
        `A ${b.status} booking cannot be cancelled`,
        "INVALID_STATUS_TRANSITION",
      );
    if (b.pickupAt.getTime() <= Date.now())
      throw ApiError.conflict(
        "The rental has already started; contact the branch to cancel",
        "BOOKING_ALREADY_STARTED",
      );

    const reason = input.reason ?? null;
    await t.Booking.where({ id }).update({
      status: input.status,
      cancelledAt: new Date(),
      cancellationReason: reason,
    });
    await t.BookingStatusHistory.create({
      bookingId: id,
      fromStatus: b.status,
      toStatus: input.status,
      changedById: userId,
      reason,
    });
  });
  return getBooking(userId, id);
}
