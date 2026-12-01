import { Router } from "express";
import { validate } from "../../middlewares/validate";
import * as locationController from "./location.controller";
import { locationQuerySchema } from "./location.validation";

export const countryRoutes = Router();
countryRoutes.get("/", locationController.listCountries);

export const locationRoutes = Router();
locationRoutes.get(
  "/",
  validate({ query: locationQuerySchema }),
  locationController.listLocations,
);
