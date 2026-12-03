import type { Request, Response } from "express";
import { actorFrom } from "../audit/audit.service";
import * as adminUserService from "./admin-user.service";
import type {
  AdminUserQuery,
  UserAdminInput,
  UserStatusInput,
} from "./admin-user.validation";

export async function listUsers(req: Request, res: Response) {
  res.json(
    await adminUserService.listUsers(req.query as unknown as AdminUserQuery),
  );
}

export async function setStatus(req: Request, res: Response) {
  res.json({
    data: await adminUserService.setStatus(
      actorFrom(req),
      req.user!,
      req.params["id"] as string,
      req.body as UserStatusInput,
    ),
  });
}

export async function setAdmin(req: Request, res: Response) {
  res.json({
    data: await adminUserService.setAdmin(
      actorFrom(req),
      req.user!,
      req.params["id"] as string,
      req.body as UserAdminInput,
    ),
  });
}

export async function deleteUser(req: Request, res: Response) {
  await adminUserService.deleteUser(
    actorFrom(req),
    req.user!,
    req.params["id"] as string,
  );
  res.status(204).end();
}

export async function getUser(req: Request, res: Response) {
  res.json({
    data: await adminUserService.getUser(req.params["id"] as string),
  });
}
