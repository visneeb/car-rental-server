import type { Request, Response } from "express";
import { actorFrom } from "../audit/audit.service";
import * as adminBookingService from "./admin-booking.service";
import type {
  AdminBookingQuery,
  AdminNoteInput,
  AdminStatusInput,
} from "./admin-booking.validation";

export async function listBookings(req: Request, res: Response) {
  res.json(
    await adminBookingService.listBookings(
      req.query as unknown as AdminBookingQuery,
    ),
  );
}

export async function previewLateFee(req: Request, res: Response) {
  const { returnedAt } = req.query as unknown as { returnedAt: Date };
  res.json({
    data: await adminBookingService.previewLateFee(
      req.params["id"] as string,
      returnedAt,
    ),
  });
}

export async function getBooking(req: Request, res: Response) {
  res.json({
    data: await adminBookingService.getBooking(req.params["id"] as string),
  });
}

export async function updateNote(req: Request, res: Response) {
  res.json({
    data: await adminBookingService.updateNote(
      actorFrom(req),
      req.params["id"] as string,
      req.body as AdminNoteInput,
    ),
  });
}

export async function updateStatus(req: Request, res: Response) {
  res.json({
    data: await adminBookingService.updateStatus(
      actorFrom(req),
      req.params["id"] as string,
      req.body as AdminStatusInput,
    ),
  });
}
