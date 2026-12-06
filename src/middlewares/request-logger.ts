import type { RequestHandler } from "express";

/* Logs one line per request when its response finishes: method, path, status, duration. */
export const requestLogger: RequestHandler = (req, res, next) => {
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    // originalUrl without the query string, which may carry search text or other personal data.
    const path = req.originalUrl.split("?")[0];
    console.log(`${req.method} ${path} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
  next();
};
