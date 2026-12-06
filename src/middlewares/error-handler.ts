import type { ErrorRequestHandler, RequestHandler } from "express";
import { ApiError } from "../utils/api-error";

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(
    ApiError.notFound(
      `Route ${req.method} ${req.path} not found`,
      "ROUTE_NOT_FOUND",
    ),
  );
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ApiError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
    return;
  }

  // Errors raised by express.json() for bad bodies.
  const type = (err as { type?: unknown }).type;
  if (type === "entity.parse.failed") {
    res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Request body is not valid JSON",
      },
    });
    return;
  }
  if (type === "entity.too.large") {
    res.status(413).json({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body is too large",
      },
    });
    return;
  }

  // Express and its parsers mark other client mistakes (bad URL encoding, charset) with a 4xx status.
  const status = (err as { status?: unknown }).status;
  if (typeof status === "number" && status >= 400 && status < 500) {
    res.status(status).json({
      error: { code: "BAD_REQUEST", message: "The request could not be read" },
    });
    return;
  }

  // Unknown errors: log the details, never send them to the client.
  console.error(err);
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Something went wrong" },
  });
};
