/**
 * Discord OAuth2 handler
 *
 * Two routes:
 *
 *  GET /api/oauth/discord
 *    → Redirects the browser to Discord's authorization URL.
 *      Scopes: identify + email
 *
 *  GET /api/oauth/callback
 *    → Discord redirects here with ?code=...
 *      We exchange the code for an access token, fetch the user profile,
 *      upsert in the DB, sign a JWT session cookie, and redirect to /.
 */

import type { Request, Response } from "express";
import { SignJWT } from "jose";
import { upsertUser } from "../db";
import { ENV } from "../_core/env";
import { COOKIE_NAME } from "../../shared/const";
import { getSessionCookieOptions } from "../_core/cookies";

const DISCORD_API = "https://discord.com/api/v10";
const DISCORD_AUTHORIZE = "https://discord.com/oauth2/authorize";
const DISCORD_TOKEN = "https://discord.com/api/oauth2/token";

// ─── Step 1: Redirect to Discord ─────────────────────────────────────────────

export function discordOauthRedirect(req: Request, res: Response) {
  if (!ENV.discordClientId) {
    res.status(503).send("Discord OAuth not configured (missing DISCORD_CLIENT_ID)");
    return;
  }

  // Store where to return after login (default: /)
  const returnTo = (req.query.returnTo as string) || "/";

  const params = new URLSearchParams({
    client_id: ENV.discordClientId,
    redirect_uri: ENV.discordRedirectUri,
    response_type: "code",
    scope: "identify email",
    // Encode returnTo in state so we can redirect back after callback
    state: Buffer.from(returnTo).toString("base64url"),
  });

  res.redirect(`${DISCORD_AUTHORIZE}?${params.toString()}`);
}

// ─── Step 2: Handle Discord callback ─────────────────────────────────────────

export async function discordOauthCallback(req: Request, res: Response) {
  const { code, state, error, error_description } = req.query as Record<string, string>;

  // Discord sent an error (e.g. user denied)
  if (error) {
    console.warn("[OAuth] Discord returned error:", error, error_description);
    res.redirect(`/?auth_error=${encodeURIComponent(error_description ?? error)}`);
    return;
  }

  if (!code) {
    res.status(400).send("Missing authorization code from Discord");
    return;
  }

  // Decode returnTo from state
  let returnTo = "/";
  try {
    if (state) returnTo = Buffer.from(state, "base64url").toString("utf8");
    // Safety: only allow relative paths
    if (returnTo.startsWith("http")) returnTo = "/";
  } catch {
    returnTo = "/";
  }

  if (!ENV.discordClientId || !ENV.discordClientSecret) {
    console.error("[OAuth] DISCORD_CLIENT_ID or DISCORD_CLIENT_SECRET not set");
    res.status(503).send("OAuth not configured");
    return;
  }

  try {
    // ── Exchange code for access token ──────────────────────────────────────
    const tokenRes = await fetch(DISCORD_TOKEN, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: ENV.discordClientId,
        client_secret: ENV.discordClientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: ENV.discordRedirectUri,
      }),
    });

    if (!tokenRes.ok) {
      const body = await tokenRes.text();
      console.error("[OAuth] Token exchange failed:", tokenRes.status, body);
      res.status(401).send("Failed to exchange Discord authorization code");
      return;
    }

    const tokenData = await tokenRes.json() as {
      access_token: string;
      token_type: string;
      scope: string;
    };

    // ── Fetch Discord user profile ───────────────────────────────────────────
    const profileRes = await fetch(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!profileRes.ok) {
      console.error("[OAuth] Failed to fetch Discord profile:", profileRes.status);
      res.status(401).send("Failed to fetch Discord user profile");
      return;
    }

    const profile = await profileRes.json() as {
      id: string;
      username: string;
      discriminator: string;
      email?: string;
      avatar: string | null;
    };

    // ── Upsert user in Supabase ──────────────────────────────────────────────
    const user = await upsertUser({
      discordId: profile.id,
      username: profile.username,
      discriminator: profile.discriminator === "0" ? null : profile.discriminator,
      email: profile.email ?? null,
      avatar: profile.avatar
        ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
        : null,
      lastSignedIn: new Date(),
      updatedAt: new Date(),
    });

    // ── Sign session JWT ─────────────────────────────────────────────────────
    const secret = new TextEncoder().encode(ENV.jwtSecret);
    const sessionToken = await new SignJWT({ sub: profile.id, role: user?.role ?? "user" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("365d")
      .sign(secret);

    // ── Set cookie and redirect ──────────────────────────────────────────────
    const cookieOptions = getSessionCookieOptions(req);
    res.cookie(COOKIE_NAME, sessionToken, cookieOptions);

    res.redirect(returnTo);
  } catch (err: any) {
    console.error("[OAuth] Unexpected error:", err.message);
    res.status(500).send("Internal server error during authentication");
  }
}
