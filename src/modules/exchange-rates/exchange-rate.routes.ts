import { Router } from "express";
import * as exchangeRateController from "./exchange-rate.controller";

// Mounted at /exchange-rates; public.
export const exchangeRateRoutes = Router();
exchangeRateRoutes.get("/", exchangeRateController.getRates);
