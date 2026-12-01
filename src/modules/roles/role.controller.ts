import type { Request, Response } from "express";
import { actorFrom } from "../audit/audit.service";
import * as roleService from "./role.service";
import { PERMISSION_KEYS } from "./role.types";
import type { SetRolePermissionsInput } from "./role.validation";

export function listPermissions(_req: Request, res: Response) {
  res.json({ data: PERMISSION_KEYS });
}

export async function listRoles(_req: Request, res: Response) {
  res.json({ data: await roleService.listRoles() });
}

export async function setRolePermissions(req: Request, res: Response) {
  const role = await roleService.setRolePermissions(
    actorFrom(req),
    req.params["name"] as string,
    (req.body as SetRolePermissionsInput).permissions,
  );
  res.json({ data: role });
}
