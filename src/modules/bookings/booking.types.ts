export const BOOKING_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "IN_PROGRESS",
  "COMPLETED",
  "NO_SHOW",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];

// The one place booking status rules live; customer and admin endpoints both check it.
const TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  PENDING: ["APPROVED", "REJECTED", "CANCELLED"],
  APPROVED: ["IN_PROGRESS", "CANCELLED", "NO_SHOW"],
  IN_PROGRESS: ["COMPLETED"],
  REJECTED: [],
  CANCELLED: [],
  COMPLETED: [],
  NO_SHOW: [],
};

export const canTransition = (from: BookingStatus, to: BookingStatus) =>
  TRANSITIONS[from].includes(to);

// Changes that are allowed or not depending on whether the pick-up time has passed.
export function timingError(
  to: BookingStatus,
  pickupAt: Date,
  now = new Date(),
) {
  const passed = pickupAt <= now;
  if (to === "APPROVED" && passed)
    return {
      code: "BOOKING_OVERDUE",
      message: "A booking cannot be approved after its pick-up time",
    };
  if (to === "NO_SHOW" && !passed)
    return {
      code: "BOOKING_NOT_STARTED",
      message: "A booking can be marked as no-show only after its pick-up time",
    };
  return null;
}

// Statuses that hold the car, so a new booking may not overlap them.
export const BLOCKING_STATUSES: BookingStatus[] = [
  "PENDING",
  "APPROVED",
  "IN_PROGRESS",
];

// A pending booking holds the car, so each customer gets few of them and unanswered ones lapse.
export const MAX_PENDING_BOOKINGS = 3;
export const PENDING_TTL_HOURS = 48;

// Bookings that count as business: confirmed, on the road, or done.
export const BOOKED_STATUSES: BookingStatus[] = [
  "APPROVED",
  "IN_PROGRESS",
  "COMPLETED",
];

// Bookings that ended without a rental.
export const LOST_STATUSES: BookingStatus[] = [
  "REJECTED",
  "CANCELLED",
  "NO_SHOW",
];
