/**
 * Cookie helpers
 * Provides consistent cookie options across sign-in and logout flows.
 */

import type { Request } from "express";
import { ONE_YEAR_MS } from "../../shared/const";

export interface SessionCookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: "none" | "lax" | "strict";
  maxAge: number;
  path: string;
}

/**
 * Returns the base options for the session cookie.
 * `sameSite: "none"` + `secure: true` is required for cross-origin iframe
 * preview environments; regular deployments are fine with this too.
 */
export function getSessionCookieOptions(req: Request): SessionCookieOptions {
  const isSecure =
    req.protocol === "https" ||
    req.headers["x-forwarded-proto"] === "https" ||
    process.env.NODE_ENV === "production";

  return {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? "none" : "lax",
    maxAge: ONE_YEAR_MS,
    path: "/",
  };
}
