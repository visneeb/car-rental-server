import type { Request, Response } from "express";
import * as bookingReportService from "./booking-report.service";
import type { BookingReportQuery } from "./booking-report.validation";

export async function getSummary(req: Request, res: Response) {
  res.json({
    data: await bookingReportService.getSummary(
      req.query as unknown as BookingReportQuery,
    ),
  });
}
