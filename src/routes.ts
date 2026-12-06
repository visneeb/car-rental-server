import { Router } from "express";
import { authenticate } from "./middlewares/authenticate";
import {
  adminAddOnRoutes,
  carAddOnRoutes,
} from "./modules/add-ons/add-on.routes";
import { auditRoutes } from "./modules/audit/audit.routes";
import { authRoutes } from "./modules/auth/auth.routes";
import { adminBookingRoutes } from "./modules/bookings/admin-booking.routes";
import { bookingReportRoutes } from "./modules/bookings/booking-report.routes";
import { bookingRoutes } from "./modules/bookings/booking.routes";
import { guestBookingRoutes } from "./modules/bookings/guest-booking.routes";
import {
  adminCarModelRoutes,
  adminCarRoutes,
} from "./modules/cars/admin-car.routes";
import { carRoutes } from "./modules/cars/car.routes";
import { exchangeRateRoutes } from "./modules/exchange-rates/exchange-rate.routes";
import {
  adminCountryRoutes,
  adminLocationRoutes,
  countryRoutes,
  locationRoutes,
} from "./modules/locations/location.routes";
import { roleRoutes } from "./modules/roles/role.routes";
import { adminUserRoutes } from "./modules/users/admin-user.routes";
import { userRoutes } from "./modules/users/user.routes";

// No login needed.
export const publicRoutes = Router();
publicRoutes.use("/auth", authRoutes);
publicRoutes.use("/auth", guestBookingRoutes);
publicRoutes.use("/countries", countryRoutes);
publicRoutes.use("/locations", locationRoutes);
publicRoutes.use("/cars", carRoutes);
publicRoutes.use("/exchange-rates", exchangeRateRoutes);

// Everything here requires a valid access token (req.user is set).
export const privateRoutes = Router();
privateRoutes.use(authenticate);
privateRoutes.use("/users", userRoutes);
privateRoutes.use("/bookings", bookingRoutes);
// /admin/*: each router checks its own permission.
privateRoutes.use("/admin/bookings", adminBookingRoutes);
privateRoutes.use("/admin/reports/bookings", bookingReportRoutes);
privateRoutes.use("/admin/add-ons", adminAddOnRoutes);
privateRoutes.use("/admin/cars/:id/add-ons", carAddOnRoutes);
privateRoutes.use("/admin/cars", adminCarRoutes);
privateRoutes.use("/admin/car-models", adminCarModelRoutes);
privateRoutes.use("/admin/countries", adminCountryRoutes);
privateRoutes.use("/admin/locations", adminLocationRoutes);
privateRoutes.use("/admin/users", adminUserRoutes);
privateRoutes.use("/admin/audit-logs", auditRoutes);
privateRoutes.use("/admin", roleRoutes);
