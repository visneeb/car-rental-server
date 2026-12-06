import { Router } from "express";
import { authorize } from "../../middlewares/authorize";
import { validate } from "../../middlewares/validate";
import { idParamsSchema } from "../../utils/schemas";
import { PERMISSIONS } from "../roles/role.types";
import * as adminBookingController from "./admin-booking.controller";
import {
  adminBookingQuerySchema,
  adminNoteSchema,
  adminStatusSchema,
  lateFeeQuerySchema,
} from "./admin-booking.validation";

// Mounted at /admin/bookings; every route needs bookings.manage.
export const adminBookingRoutes = Router();

adminBookingRoutes.use(authorize(PERMISSIONS.BOOKINGS_MANAGE));

adminBookingRoutes.get(
  "/",
  validate({ query: adminBookingQuerySchema }),
  adminBookingController.listBookings,
);
adminBookingRoutes.get(
  "/:id/late-fee",
  validate({ params: idParamsSchema, query: lateFeeQuerySchema }),
  adminBookingController.previewLateFee,
);
adminBookingRoutes.get(
  "/:id",
  validate({ params: idParamsSchema }),
  adminBookingController.getBooking,
);
adminBookingRoutes.patch(
  "/:id",
  validate({ params: idParamsSchema, body: adminNoteSchema }),
  adminBookingController.updateNote,
);
adminBookingRoutes.patch(
  "/:id/status",
  validate({ params: idParamsSchema, body: adminStatusSchema }),
  adminBookingController.updateStatus,
);
