import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  // No default: a server that forgot it must not run with development settings (insecure cookie).
  NODE_ENV: z.enum(["development", "test", "production"]),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url(),
  // Number of reverse proxies in front of the API, so rate limits and logs see the client's IP.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  // Where browsers reach this API; used in uploaded photo links.
  PUBLIC_URL: z.url({ protocol: /^https?$/ }).optional(),
  // Comma-separated list of frontend origins allowed to call the API with cookies.
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
  JWT_ACCESS_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
});

// The example secret is public, so anyone could sign their own tokens with it.
const checkedSchema = envSchema.refine(
  (e) =>
    e.NODE_ENV !== "production" ||
    !e.JWT_ACCESS_SECRET.startsWith("change-me"),
  {
    message: "Replace the example JWT_ACCESS_SECRET before running in production",
    path: ["JWT_ACCESS_SECRET"],
  },
);

const parsed = checkedSchema.safeParse(process.env);
if (!parsed.success) {
  console.error(
    "Invalid environment variables:\n" + z.prettifyError(parsed.error),
  );
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";
