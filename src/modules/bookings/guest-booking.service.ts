import { db } from "../../config/database";
import { hashPassword } from "../../utils/password";
import {
  asEmailTaken,
  createCustomer,
  startSession,
} from "../auth/auth.service";
import { asAlreadyBooked, getBooking, insertBooking } from "./booking.service";
import type { GuestBookingInput } from "./guest-booking.validation";

/* A new customer's first booking: the account, booking and session are all saved, or none is. */
export async function registerAndBook({ account, booking }: GuestBookingInput) {
  const passwordHash = await hashPassword(account.password);
  return db
    .transaction(async (tx) => {
      const t = tx.orm.public;
      const userId = await createCustomer(t, account, passwordHash);
      const bookingId = await insertBooking(t, userId, booking);
      return {
        session: await startSession(userId, t),
        booking: await getBooking(userId, bookingId, t),
      };
    })
    .catch((err: unknown) => {
      throw asAlreadyBooked(asEmailTaken(err));
    });
}
