import type { Request, Response } from "express";
import { actorFrom } from "../audit/audit.service";
import * as addOnService from "./add-on.service";
import type {
  CreateAddOnInput,
  OfferAddOnInput,
  UpdateAddOnInput,
} from "./add-on.validation";

export async function listAddOns(_req: Request, res: Response) {
  res.json({ data: await addOnService.listAddOns() });
}

export async function createAddOn(req: Request, res: Response) {
  res.status(201).json({
    data: await addOnService.createAddOn(
      actorFrom(req),
      req.body as CreateAddOnInput,
    ),
  });
}

export async function updateAddOn(req: Request, res: Response) {
  res.json({
    data: await addOnService.updateAddOn(
      actorFrom(req),
      req.params["id"] as string,
      req.body as UpdateAddOnInput,
    ),
  });
}

export async function listCarAddOns(req: Request, res: Response) {
  res.json({
    data: await addOnService.listCarAddOns(req.params["id"] as string),
  });
}

export async function offerAddOn(req: Request, res: Response) {
  res.json({
    data: await addOnService.offerAddOn(
      actorFrom(req),
      req.params["id"] as string,
      req.params["addOnId"] as string,
      req.body as OfferAddOnInput,
    ),
  });
}

export async function withdrawAddOn(req: Request, res: Response) {
  res.json({
    data: await addOnService.withdrawAddOn(
      actorFrom(req),
      req.params["id"] as string,
      req.params["addOnId"] as string,
    ),
  });
}
