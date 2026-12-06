import type { Request, Response } from "express";
import { sendSession } from "../auth/auth.controller";
import { registerAndBook } from "./guest-booking.service";
import type { GuestBookingInput } from "./guest-booking.validation";

export async function registerWithBooking(req: Request, res: Response) {
  const { session, booking } = await registerAndBook(
    req.body as GuestBookingInput,
  );
  sendSession(res, 201, session, { booking });
}
