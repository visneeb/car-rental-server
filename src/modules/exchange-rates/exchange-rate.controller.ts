import type { Request, Response } from "express";
import * as exchangeRateService from "./exchange-rate.service";

export async function getRates(_req: Request, res: Response) {
  res.json({ data: await exchangeRateService.getRates() });
}
