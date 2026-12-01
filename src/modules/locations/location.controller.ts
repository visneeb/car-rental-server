import type { Request, Response } from "express";
import * as locationService from "./location.service";
import type { LocationQuery } from "./location.validation";

export async function listCountries(_req: Request, res: Response) {
  res.json({ data: await locationService.listCountries() });
}

export async function listLocations(req: Request, res: Response) {
  res.json({
    data: await locationService.listLocations(req.query as LocationQuery),
  });
}
