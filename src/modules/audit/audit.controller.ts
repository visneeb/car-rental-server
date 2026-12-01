import type { Request, Response } from "express";
import * as auditService from "./audit.service";
import type { AuditQuery } from "./audit.validation";

export async function listAuditLogs(req: Request, res: Response) {
  res.json(await auditService.listAuditLogs(req.query as unknown as AuditQuery));
}
