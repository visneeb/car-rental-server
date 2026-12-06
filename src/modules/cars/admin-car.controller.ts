import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Request, Response } from "express";
import { z } from "zod";
import { env } from "../../config/env";
import { UPLOAD_DIR } from "../../config/uploads";
import { ApiError } from "../../utils/api-error";
import { actorFrom } from "../audit/audit.service";
import * as adminCarService from "./admin-car.service";
import * as carModelService from "./car-model.service";
import {
  createCarModelSchema,
  createCarSchema,
  type AdminCarQuery,
  type CarStatusInput,
  type CreateCarInput,
  type CreateCarModelInput,
  type UpdateCarModelInput,
  type UpdateCarInput,
} from "./admin-car.validation";

export async function createCar(req: Request, res: Response) {
  res.status(201).json({
    data: await adminCarService.createCar(
      actorFrom(req),
      req.body as CreateCarInput,
    ),
  });
}

export async function getCar(req: Request, res: Response) {
  res.json({ data: await adminCarService.getCar(req.params["id"] as string) });
}

export async function updateCar(req: Request, res: Response) {
  res.json({
    data: await adminCarService.updateCar(
      actorFrom(req),
      req.params["id"] as string,
      req.body as UpdateCarInput,
    ),
  });
}

export async function updateStatus(req: Request, res: Response) {
  res.json({
    data: await adminCarService.updateStatus(
      actorFrom(req),
      req.params["id"] as string,
      req.body as CarStatusInput,
    ),
  });
}

export async function deleteCar(req: Request, res: Response) {
  await adminCarService.deleteCar(actorFrom(req), req.params["id"] as string);
  res.status(204).end();
}

// Detected from the file's first bytes, not the Content-Type header, which the client controls.
const IMAGE_TYPES = [
  {
    ext: "jpg",
    test: (b: Buffer) =>
      b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  },
  {
    ext: "png",
    test: (b: Buffer) =>
      b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  },
  {
    ext: "webp",
    test: (b: Buffer) =>
      b.subarray(0, 4).toString() === "RIFF" &&
      b.subarray(8, 12).toString() === "WEBP",
  },
];

// Body is the raw image (see the route); responds with the URL to send as imageUrl when creating a car.
export async function uploadImage(req: Request, res: Response) {
  const file: unknown = req.body;
  const type = Buffer.isBuffer(file) && IMAGE_TYPES.find((t) => t.test(file));
  if (!type || !Buffer.isBuffer(file))
    throw ApiError.badRequest("Upload a JPEG, PNG or WebP image up to 5 MB");

  // Random name so nobody can guess other files and two uploads never collide.
  const name = `${randomUUID()}.${type.ext}`;
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, name), file);
  // Not built from the Host header, which the client controls and this link is stored.
  const base = env.PUBLIC_URL ?? `http://localhost:${env.PORT}`;
  res
    .status(201)
    .json({ data: { url: new URL(`/uploads/${name}`, base).href } });
}

// The client builds its form checks from this, so limits live only in createCarSchema.
export function getCreateSchema(_req: Request, res: Response) {
  res.json({ data: z.toJSONSchema(createCarSchema, { io: "input" }) });
}

export async function listCars(req: Request, res: Response) {
  res.json(
    await adminCarService.listCars(req.query as unknown as AdminCarQuery),
  );
}

export function getCreateModelSchema(_req: Request, res: Response) {
  res.json({ data: z.toJSONSchema(createCarModelSchema, { io: "input" }) });
}

export async function listModels(_req: Request, res: Response) {
  res.json({ data: await carModelService.listModels() });
}

export async function getModel(req: Request, res: Response) {
  res.json({
    data: await carModelService.getModel(req.params["id"] as string),
  });
}

export async function createModel(req: Request, res: Response) {
  res.status(201).json({
    data: await carModelService.createModel(
      actorFrom(req),
      req.body as CreateCarModelInput,
    ),
  });
}

export async function updateModel(req: Request, res: Response) {
  res.json({
    data: await carModelService.updateModel(
      actorFrom(req),
      req.params["id"] as string,
      req.body as UpdateCarModelInput,
    ),
  });
}
