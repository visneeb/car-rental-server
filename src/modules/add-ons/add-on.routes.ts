import { Router } from "express";
import { authorize } from "../../middlewares/authorize";
import { validate } from "../../middlewares/validate";
import { idParamsSchema } from "../../utils/schemas";
import { PERMISSIONS } from "../roles/role.types";
import * as addOnController from "./add-on.controller";
import {
  carAddOnParamsSchema,
  createAddOnSchema,
  offerAddOnSchema,
  updateAddOnSchema,
} from "./add-on.validation";

// Mounted at /admin/add-ons: the catalogue. Needs cars.manage, like car prices.
export const adminAddOnRoutes = Router();

adminAddOnRoutes.use(authorize(PERMISSIONS.CARS_MANAGE));

adminAddOnRoutes.get("/", addOnController.listAddOns);
adminAddOnRoutes.post(
  "/",
  validate({ body: createAddOnSchema }),
  addOnController.createAddOn,
);
adminAddOnRoutes.patch(
  "/:id",
  validate({ params: idParamsSchema, body: updateAddOnSchema }),
  addOnController.updateAddOn,
);

// Mounted at /admin/cars/:id/add-ons: what one car offers. mergeParams keeps :id.
export const carAddOnRoutes = Router({ mergeParams: true });

carAddOnRoutes.use(authorize(PERMISSIONS.CARS_MANAGE));

carAddOnRoutes.get(
  "/",
  validate({ params: idParamsSchema }),
  addOnController.listCarAddOns,
);
carAddOnRoutes.put(
  "/:addOnId",
  validate({ params: carAddOnParamsSchema, body: offerAddOnSchema }),
  addOnController.offerAddOn,
);
carAddOnRoutes.delete(
  "/:addOnId",
  validate({ params: carAddOnParamsSchema }),
  addOnController.withdrawAddOn,
);
