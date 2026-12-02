import type { Request, Response } from "express";
import * as adminCarService from "./admin-car.service";
import type { AdminCarQuery } from "./admin-car.validation";

export async function listCars(req: Request, res: Response) {
  res.json(
    await adminCarService.listCars(req.query as unknown as AdminCarQuery),
  );
}
