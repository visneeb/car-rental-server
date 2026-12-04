import { Router } from "express";
import { authorize } from "../../middlewares/authorize";
import { validate } from "../../middlewares/validate";
import { PERMISSIONS } from "../roles/role.types";
import * as bookingReportController from "./booking-report.controller";
import { bookingReportQuerySchema } from "./booking-report.validation";

// Mounted at /admin/reports/bookings.
export const bookingReportRoutes = Router();

bookingReportRoutes.get(
  "/",
  authorize(PERMISSIONS.REPORTS_VIEW),
  validate({ query: bookingReportQuerySchema }),
  bookingReportController.getSummary,
);
