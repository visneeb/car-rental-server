import type { Request, Response } from "express";
import * as permissionService from "./permission.service";
import { PERMISSION_KEYS } from "./permission.types";
import type { SetRolePermissionsInput } from "./permission.validation";

export function listPermissions(_req: Request, res: Response) {
  res.json({ data: PERMISSION_KEYS });
}

export async function listRoles(_req: Request, res: Response) {
  res.json({ data: await permissionService.listRoles() });
}

export async function setRolePermissions(req: Request, res: Response) {
  const role = await permissionService.setRolePermissions(
    req.params["roleName"] as string,
    (req.body as SetRolePermissionsInput).permissions,
  );
  res.json({ data: role });
}
