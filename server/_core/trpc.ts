/**
 * tRPC initialisation
 * Exports the router factory, procedure builders (public & protected), and
 * the Express adapter used in server/index.ts.
 */

import { initTRPC, TRPCError } from "@trpc/server";
import * as trpcExpress from "@trpc/server/adapters/express";
import superjson from "superjson";
import type { Request } from "express";
import { getUserByDiscordId } from "../db";
import type { TrpcContext } from "./context";
import { COOKIE_NAME, UNAUTHED_ERR_MSG, NOT_ADMIN_ERR_MSG } from "../../shared/const";
import { ENV } from "./env";
import { jwtVerify } from "jose";

// ─── User resolution ──────────────────────────────────────────────────────────

export async function resolveUser(req: Request) {
  // 1. Try session cookie
  const rawCookie = req.headers.cookie ?? "";
  const sessionId = parseCookieValue(rawCookie, COOKIE_NAME);

  // 2. Fallback: Bearer token (preview iframe / bot internal calls)
  const bearerToken = parseBearerToken(req.headers.authorization);

  const token = sessionId ?? bearerToken;
  if (!token) return null;

  try {
    const secret = new TextEncoder().encode(ENV.jwtSecret);
    const { payload } = await jwtVerify(token, secret);
    const openId = payload.sub;
    if (!openId) return null;
    return await getUserByDiscordId(openId) ?? null;
  } catch {
    return null;
  }
}

function parseCookieValue(cookieHeader: string, name: string): string | null {
  const pair = cookieHeader
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name}=`));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : null;
}

function parseBearerToken(authorization?: string): string | null {
  if (!authorization?.startsWith("Bearer ")) return null;
  return authorization.slice(7) || null;
}

// ─── Context factory (async — user is resolved once per request) ─────────────

export async function createContext({
  req,
  res,
}: trpcExpress.CreateExpressContextOptions): Promise<TrpcContext> {
  const user = await resolveUser(req);
  return { user, req, res };
}

// ─── tRPC instance ────────────────────────────────────────────────────────────

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const middleware = t.middleware;

// ─── Middleware ───────────────────────────────────────────────────────────────

/** ctx.user is already resolved — just pass it through */
const resolveUserMiddleware = middleware(({ ctx, next }) => {
  return next({ ctx });
});

const enforceAuth = middleware(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});

const enforceAdmin = middleware(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  if (ctx.user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});

// ─── Procedure builders ───────────────────────────────────────────────────────

/** No auth required */
export const publicProcedure = t.procedure.use(resolveUserMiddleware);

/** Requires a signed-in user */
export const protectedProcedure = t.procedure.use(enforceAuth);

/** Requires admin role */
export const adminProcedure = t.procedure.use(enforceAdmin);

// ─── Express adapter helper ───────────────────────────────────────────────────

export { trpcExpress };
