import { Router } from "express";
import { authorize } from "../../middlewares/authorize";
import { validate } from "../../middlewares/validate";
import { PERMISSIONS } from "../roles/role.types";
import * as locationController from "./location.controller";
import {
  countryQuerySchema,
  createCountrySchema,
  createLocationSchema,
  locationQuerySchema,
} from "./location.validation";

export const countryRoutes = Router();
countryRoutes.get(
  "/",
  validate({ query: countryQuerySchema }),
  locationController.listCountries,
);

export const locationRoutes = Router();
locationRoutes.get(
  "/",
  validate({ query: locationQuerySchema }),
  locationController.listLocations,
);

// Mounted at /admin/countries.
export const adminCountryRoutes = Router();
adminCountryRoutes.post(
  "/",
  authorize(PERMISSIONS.LOCATIONS_MANAGE),
  validate({ body: createCountrySchema }),
  locationController.createCountry,
);

// Mounted at /admin/locations.
export const adminLocationRoutes = Router();
adminLocationRoutes.post(
  "/",
  authorize(PERMISSIONS.LOCATIONS_MANAGE),
  validate({ body: createLocationSchema }),
  locationController.createLocation,
);
