import { Router } from "express";
import { validate } from "../../middlewares/validate";
import { idParamsSchema } from "../../utils/schemas";
import * as bookingController from "./booking.controller";
import {
  bookingQuerySchema,
  createBookingSchema,
  customerStatusSchema,
} from "./booking.validation";

// The signed-in customer's own bookings. Mounted on the private router.
export const bookingRoutes = Router();

bookingRoutes.post(
  "/",
  validate({ body: createBookingSchema }),
  bookingController.createBooking,
);
bookingRoutes.get(
  "/",
  validate({ query: bookingQuerySchema }),
  bookingController.listBookings,
);
bookingRoutes.get(
  "/:id",
  validate({ params: idParamsSchema }),
  bookingController.getBooking,
);
bookingRoutes.patch(
  "/:id/status",
  validate({ params: idParamsSchema, body: customerStatusSchema }),
  bookingController.updateStatus,
);
