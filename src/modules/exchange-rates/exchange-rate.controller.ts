import type { Request, Response } from "express";
import * as exchangeRateService from "./exchange-rate.service";

export async function getRates(_req: Request, res: Response) {
  const [rates, regions] = await Promise.all([
    exchangeRateService.getRates(),
    exchangeRateService.getCurrencyRegions(),
  ]);
  res.json({ data: { ...rates, ...regions } });
}
