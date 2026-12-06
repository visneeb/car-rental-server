import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { UPLOAD_DIR } from "./config/uploads";
import { errorHandler, notFoundHandler } from "./middlewares/error-handler";
import { apiLimiter } from "./middlewares/rate-limit";
import { requestLogger } from "./middlewares/request-logger";
import { privateRoutes, publicRoutes } from "./routes";

export function createApp() {
  const app = express();
  app.set("trust proxy", env.TRUST_PROXY);

  app.use(requestLogger);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  // helmet defaults to same-origin for resources, which would block the web app (another origin) from showing photos.
  app.use(
    "/uploads",
    (_req, res, next) => {
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      next();
    },
    express.static(UPLOAD_DIR, { maxAge: "1y", immutable: true }),
  );

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Public first: anything it doesn't match falls through to the private routes.
  app.use("/api/v1", apiLimiter, publicRoutes, privateRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
