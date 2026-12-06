import type { Request, Response } from "express";
import { actorFrom } from "../audit/audit.service";
import * as locationService from "./location.service";
import type {
  CountryQuery,
  CreateCountryInput,
  CreateLocationInput,
  LocationQuery,
} from "./location.validation";

export async function listCountries(req: Request, res: Response) {
  res.json({
    data: await locationService.listCountries(req.query as CountryQuery),
  });
}

export async function listLocations(req: Request, res: Response) {
  res.json({
    data: await locationService.listLocations(req.query as LocationQuery),
  });
}

export async function createCountry(req: Request, res: Response) {
  res.status(201).json({
    data: await locationService.createCountry(
      actorFrom(req),
      req.body as CreateCountryInput,
    ),
  });
}

export async function createLocation(req: Request, res: Response) {
  res.status(201).json({
    data: await locationService.createLocation(
      actorFrom(req),
      req.body as CreateLocationInput,
    ),
  });
}
