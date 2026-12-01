import { Router } from "express";
import { authorize } from "../../middlewares/authorize";
import { validate } from "../../middlewares/validate";
import { PERMISSIONS } from "../roles/role.types";
import * as auditController from "./audit.controller";
import { auditQuerySchema } from "./audit.validation";

// Mounted at /admin/audit-logs.
export const auditRoutes = Router();

auditRoutes.get(
  "/",
  authorize(PERMISSIONS.REPORTS_VIEW),
  validate({ query: auditQuerySchema }),
  auditController.listAuditLogs,
);
