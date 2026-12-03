import { or } from "@prisma/orm-postgres/orm-client";
import { db, type Orm } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import { likeContains } from "../../utils/like";
import { pageMeta } from "../../utils/schemas";
import { audit, type Actor, type AuditAction } from "../audit/audit.service";
import type {
  AdminBookingQuery,
  AdminNoteInput,
  AdminStatusInput,
} from "./admin-booking.validation";
import { toBookingDto, withDetails, type BookingRow } from "./booking.service";
import {
  canTransition,
  timingError,
  type BookingStatus,
} from "./booking.types";

const withAdminDetails = (t: Orm) =>
  withDetails(t)
    .include("reviewedBy")
    .include("statusHistory", (h) =>
      h.include("changedBy").orderBy((x) => x.createdAt.asc()),
    );

type AdminBookingRow = NonNullable<
  Awaited<ReturnType<ReturnType<typeof withAdminDetails>["first"]>>
>;

// The customer view plus back-office fields.
const toAdminSummary = (b: BookingRow) => {
  const dto = toBookingDto(b);
  return {
    ...dto,
    // Staff need to know which physical car; several share a model.
    car: { ...dto.car, licensePlate: b.car!.licensePlate },
    customer: {
      id: b.userId,
      name: b.customerName,
      email: b.customerEmail,
      phone: b.customerPhone,
    },
    adminNote: b.adminNote,
    reviewedAt: b.reviewedAt,
    updatedAt: b.updatedAt,
  };
};

const toAdminDetail = ({
  reviewedBy,
  statusHistory,
  ...b
}: AdminBookingRow) => ({
  ...toAdminSummary(b),
  reviewedBy: reviewedBy && { id: reviewedBy.id, email: reviewedBy.email },
  statusHistory: statusHistory.map((h) => ({
    fromStatus: h.fromStatus,
    toStatus: h.toStatus,
    reason: h.reason,
    changedBy: h.changedBy && { id: h.changedBy.id, email: h.changedBy.email },
    createdAt: h.createdAt,
  })),
});

export async function listBookings(q: AdminBookingQuery) {
  let query = withDetails(db.orm.public);
  if (q.status) query = query.where({ status: q.status });
  if (q.userId) query = query.where({ userId: q.userId });
  if (q.locationId) query = query.where({ pickupLocationId: q.locationId });
  if (q.from) query = query.where((b) => b.pickupAt.gte(q.from!));
  if (q.to) query = query.where((b) => b.pickupAt.lt(q.to!));
  if (q.q) {
    const pattern = likeContains(q.q);
    query = query.where((b) =>
      or(b.bookingNumber.ilike(pattern), b.customerEmail.ilike(pattern)),
    );
  }

  const [rows, { total }] = await Promise.all([
    query
      .orderBy([(b) => b.createdAt.desc(), (b) => b.id.desc()])
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize)
      .all(),
    query.aggregate((a) => ({ total: a.count() })),
  ]);
  return { data: rows.map(toAdminSummary), meta: pageMeta(q, total) };
}

async function findDetail(t: Orm, id: string) {
  const b = await withAdminDetails(t).where({ id }).first();
  if (!b) throw ApiError.notFound("Booking not found", "BOOKING_NOT_FOUND");
  return toAdminDetail(b);
}

export const getBooking = (id: string) => findDetail(db.orm.public, id);

export async function updateNote(
  actor: Actor,
  id: string,
  input: AdminNoteInput,
) {
  return db.transaction(async (tx) => {
    const t = tx.orm.public;
    const b = await t.Booking.where({ id }).forUpdate().first();
    if (!b) throw ApiError.notFound("Booking not found", "BOOKING_NOT_FOUND");
    await t.Booking.where({ id }).update({ adminNote: input.adminNote });
    await audit(t, actor, {
      action: "UPDATE",
      entityType: "Booking",
      entityId: id,
      before: { adminNote: b.adminNote },
      after: { adminNote: input.adminNote },
    });
    return findDetail(t, id);
  });
}

const AUDIT_ACTION: Partial<Record<BookingStatus, AuditAction>> = {
  APPROVED: "APPROVE",
  REJECTED: "REJECT",
  CANCELLED: "CANCEL",
};

export async function updateStatus(
  actor: Actor,
  id: string,
  input: AdminStatusInput,
) {
  return db.transaction(async (tx) => {
    const t = tx.orm.public;
    const b = await t.Booking.where({ id }).forUpdate().first();
    if (!b) throw ApiError.notFound("Booking not found", "BOOKING_NOT_FOUND");

    const from = b.status as BookingStatus;
    const to = input.status;
    if (!canTransition(from, to))
      throw ApiError.conflict(
        `Cannot change a booking from ${from} to ${to}`,
        "INVALID_STATUS_TRANSITION",
      );
    const tooEarlyOrLate = timingError(to, b.pickupAt);
    if (tooEarlyOrLate)
      throw ApiError.conflict(tooEarlyOrLate.message, tooEarlyOrLate.code);

    const now = new Date();
    const reason = input.reason ?? null;
    const changes = {
      status: to,
      ...((to === "APPROVED" || to === "REJECTED") && {
        reviewedById: actor.id,
        reviewedAt: now,
      }),
      ...(to === "REJECTED" && { rejectionReason: reason }),
      ...(to === "CANCELLED" && {
        cancelledAt: now,
        cancellationReason: reason,
      }),
    };
    await t.Booking.where({ id }).update(changes);
    await t.BookingStatusHistory.create({
      bookingId: id,
      fromStatus: from,
      toStatus: to,
      changedById: actor.id,
      reason,
    });
    await audit(t, actor, {
      action: AUDIT_ACTION[to] ?? "UPDATE",
      entityType: "Booking",
      entityId: id,
      before: { status: from },
      after: { status: to, ...(reason && { reason }) },
    });
    return findDetail(t, id);
  });
}
