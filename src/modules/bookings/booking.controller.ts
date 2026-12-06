import type { Request, Response } from "express";
import * as bookingService from "./booking.service";
import type {
  BookingQuery,
  CreateBookingInput,
  CustomerStatusInput,
} from "./booking.validation";

// Routes using these handlers sit behind `authenticate`, so req.user is set.

export async function createBooking(req: Request, res: Response) {
  const booking = await bookingService.createBooking(
    req.user!.id,
    req.body as CreateBookingInput,
  );
  res
    .status(201)
    .location(`/api/v1/bookings/${booking.id}`)
    .json({ data: booking });
}

export async function listBookings(req: Request, res: Response) {
  res.json(
    await bookingService.listBookings(
      req.user!.id,
      req.query as unknown as BookingQuery,
    ),
  );
}

export async function getBooking(req: Request, res: Response) {
  res.json({
    data: await bookingService.getBooking(
      req.user!.id,
      req.params["id"] as string,
    ),
  });
}

export async function updateStatus(req: Request, res: Response) {
  const booking = await bookingService.updateStatusAsCustomer(
    req.user!.id,
    req.params["id"] as string,
    req.body as CustomerStatusInput,
  );
  res.json({ data: booking });
}
