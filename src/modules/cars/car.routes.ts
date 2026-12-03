import { Router } from "express";
import { validate } from "../../middlewares/validate";
import { idParamsSchema } from "../../utils/schemas";
import { quoteSchema } from "../bookings/booking.validation";
import * as carController from "./car.controller";
import { carQuerySchema } from "./car.validation";

// Public catalog.
export const carRoutes = Router();

carRoutes.get("/", validate({ query: carQuerySchema }), carController.listCars);
// Before "/:id" so "options" is not read as an id.
carRoutes.get("/options", carController.listOptions);
carRoutes.get(
  "/:id",
  validate({ params: idParamsSchema }),
  carController.getCar,
);
// POST because the selected options are a structured body; it reads only and stores nothing.
carRoutes.post(
  "/:id/quote",
  validate({ params: idParamsSchema, body: quoteSchema }),
  carController.quote,
);
