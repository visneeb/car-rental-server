import { Router } from "express";
import { authorize } from "../../middlewares/authorize";
import { validate } from "../../middlewares/validate";
import { PERMISSIONS } from "../roles/role.types";
import * as adminCarController from "./admin-car.controller";
import { adminCarQuerySchema } from "./admin-car.validation";

// Mounted at /admin/cars; every route needs cars.manage.
export const adminCarRoutes = Router();

adminCarRoutes.use(authorize(PERMISSIONS.CARS_MANAGE));

adminCarRoutes.get(
  "/",
  validate({ query: adminCarQuerySchema }),
  adminCarController.listCars,
);
