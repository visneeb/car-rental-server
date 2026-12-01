import "dotenv/config";
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "../prisma/contract";
import contractJson from "../prisma/contract.json";

export const contract = contractFromJson<Contract>(contractJson);

export const db = postgres({ contract, url: process.env["DATABASE_URL"]! });

/** The ORM models, from `db` or a transaction's `tx`; services take it so they work in both. */
export type Orm = typeof db.orm.public;
