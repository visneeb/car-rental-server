import type { CookieOptions, Request, Response } from "express";
import { isProduction } from "../../config/env";
import { ApiError } from "../../utils/api-error";
import { actorFrom, clientFrom } from "../audit/audit.service";
import * as authService from "./auth.service";
import type { AuthSessionResult } from "./auth.types";
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
} from "./auth.validation";

const REFRESH_COOKIE = "refresh_token";

// The refresh token lives only in an httpOnly cookie scoped to the auth routes,
// so page scripts cannot read it and it is not sent to any other endpoint.
const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: "strict",
  path: "/api/v1/auth",
};

export function sendSession(
  res: Response,
  status: number,
  session: AuthSessionResult,
  extra?: object,
) {
  res.cookie(REFRESH_COOKIE, session.refreshToken, {
    ...refreshCookieOptions,
    expires: session.refreshTokenExpiresAt,
  });
  res.status(status).json({
    data: { accessToken: session.accessToken, user: session.user, ...extra },
  });
}

const readRefreshCookie = (req: Request): string | undefined => {
  const value: unknown = req.cookies?.[REFRESH_COOKIE];
  return typeof value === "string" ? value : undefined;
};

export async function register(req: Request, res: Response) {
  sendSession(res, 201, await authService.register(req.body as RegisterInput));
}

export async function login(req: Request, res: Response) {
  sendSession(
    res,
    200,
    await authService.login(req.body as LoginInput, clientFrom(req)),
  );
}

export async function changePassword(req: Request, res: Response) {
  sendSession(
    res,
    200,
    await authService.changePassword(
      actorFrom(req),
      req.body as ChangePasswordInput,
    ),
  );
}

export async function refresh(req: Request, res: Response) {
  try {
    sendSession(res, 200, await authService.refresh(readRefreshCookie(req)));
  } catch (err) {
    // Only a rejected session clears the cookie; a transient failure must not sign the user out.
    if (err instanceof ApiError && err.status === 401)
      res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
    throw err;
  }
}

export async function logout(req: Request, res: Response) {
  await authService.logout(readRefreshCookie(req));
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
  res.status(204).end();
}
