import type { Request, Response } from "express";
import * as userService from "./user.service";
import type { UpdateMeInput } from "./user.validation";

// Routes using these handlers run `authenticate` first, so req.user is set.

export async function getMe(req: Request, res: Response) {
  const user = await userService.getPublicUser(req.user!.id);
  res.json({ data: user });
}

export async function updateMe(req: Request, res: Response) {
  const user = await userService.updateProfile(
    req.user!.id,
    req.body as UpdateMeInput,
  );
  res.json({ data: user });
}
