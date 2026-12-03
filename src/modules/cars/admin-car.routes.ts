import express, { Router } from "express";
import { authorize } from "../../middlewares/authorize";
import { validate } from "../../middlewares/validate";
import { PERMISSIONS } from "../roles/role.types";
import * as adminCarController from "./admin-car.controller";
import { idParamsSchema } from "../../utils/schemas";
import {
  adminCarQuerySchema,
  carStatusSchema,
  createCarModelSchema,
  updateCarModelSchema,
  createCarSchema,
  updateCarSchema,
} from "./admin-car.validation";

// Mounted at /admin/cars; every route needs cars.manage.
export const adminCarRoutes = Router();

adminCarRoutes.use(authorize(PERMISSIONS.CARS_MANAGE));

adminCarRoutes.get(
  "/",
  validate({ query: adminCarQuerySchema }),
  adminCarController.listCars,
);
adminCarRoutes.get("/schema", adminCarController.getCreateSchema);
// Raw body, not multipart: the client sends the file itself with its image Content-Type.
adminCarRoutes.post(
  "/images",
  express.raw({
    type: ["image/jpeg", "image/png", "image/webp"],
    limit: "5mb",
  }),
  adminCarController.uploadImage,
);
adminCarRoutes.post(
  "/",
  validate({ body: createCarSchema }),
  adminCarController.createCar,
);
// Keep these after the fixed paths above ("/schema", "/images") so they aren't read as an id.
adminCarRoutes.get(
  "/:id",
  validate({ params: idParamsSchema }),
  adminCarController.getCar,
);
adminCarRoutes.patch(
  "/:id",
  validate({ params: idParamsSchema, body: updateCarSchema }),
  adminCarController.updateCar,
);
adminCarRoutes.patch(
  "/:id/status",
  validate({ params: idParamsSchema, body: carStatusSchema }),
  adminCarController.updateStatus,
);
adminCarRoutes.delete(
  "/:id",
  validate({ params: idParamsSchema }),
  adminCarController.deleteCar,
);

// Mounted at /admin/car-models; same permission.
export const adminCarModelRoutes = Router();

adminCarModelRoutes.use(authorize(PERMISSIONS.CARS_MANAGE));

adminCarModelRoutes.get("/", adminCarController.listModels);
adminCarModelRoutes.get("/schema", adminCarController.getCreateModelSchema);
adminCarModelRoutes.post(
  "/",
  validate({ body: createCarModelSchema }),
  adminCarController.createModel,
);
adminCarModelRoutes.get(
  "/:id",
  validate({ params: idParamsSchema }),
  adminCarController.getModel,
);
adminCarModelRoutes.patch(
  "/:id",
  validate({ params: idParamsSchema, body: updateCarModelSchema }),
  adminCarController.updateModel,
);
