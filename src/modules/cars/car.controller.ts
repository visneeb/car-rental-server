import type { Request, Response } from "express";
import * as bookingService from "../bookings/booking.service";
import type { QuoteInput } from "../bookings/booking.validation";
import * as carService from "./car.service";
import {
  CAR_CATEGORIES,
  CAR_STATUSES,
  FUEL_TYPES,
  TRANSMISSIONS,
  type CarQuery,
} from "./car.validation";

// Every choice list the car forms and filters need, so the client hardcodes none of them.
export function listOptions(_req: Request, res: Response) {
  res.json({
    data: {
      categories: CAR_CATEGORIES,
      transmissions: TRANSMISSIONS,
      fuelTypes: FUEL_TYPES,
      statuses: CAR_STATUSES,
    },
  });
}

export async function listCars(req: Request, res: Response) {
  res.json(await carService.listCars(req.query as unknown as CarQuery));
}

export async function getCar(req: Request, res: Response) {
  res.json({ data: await carService.getCar(req.params["id"] as string) });
}

export async function quote(req: Request, res: Response) {
  res.json({
    data: await bookingService.quoteRental(
      req.params["id"] as string,
      req.body as QuoteInput,
    ),
  });
}
