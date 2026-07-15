/**
 * Server environment configuration
 * Single source of truth for all env vars on the server side.
 */

export const ENV = {
  // ─── Supabase ─────────────────────────────────────────────────────────────
  /** Supabase project URL — e.g. https://xxx.supabase.co */
  supabaseUrl: process.env.SUPABASE_URL ?? "",

  /**
   * Supabase service_role key — bypasses RLS; server-side only, never exposed to browser.
   * Found at: Supabase Dashboard → Settings → API → service_role (secret)
   */
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",

  // ─── Security ─────────────────────────────────────────────────────────────
  /** Secret used to sign session JWTs — must be strong in production */
  jwtSecret: process.env.JWT_SECRET ?? "change-me-in-production",

  /** AES-256 key for encrypting Discord tokens at rest — must be exactly 32 chars */
  encryptionKey: process.env.ENCRYPTION_KEY ?? "change-me-32-chars-exactly!!!!!",

  /** Shared secret between the bot and the server's /api/bot routes */
  botApiSecret: process.env.BOT_API_SECRET ?? "change-me-bot-secret",

  // ─── Discord OAuth2 ───────────────────────────────────────────────────────
  /** Client ID from https://discord.com/developers/applications → OAuth2 */
  discordClientId: process.env.DISCORD_CLIENT_ID ?? "",

  /** Client Secret from Discord developer portal */
  discordClientSecret: process.env.DISCORD_CLIENT_SECRET ?? "",

  /**
   * Full redirect URI registered in Discord developer portal.
   * Must be set to: https://your-domain.com/api/oauth/callback
   * (or http://localhost:3000/api/oauth/callback for local dev)
   */
  discordRedirectUri: process.env.DISCORD_REDIRECT_URI ?? "http://localhost:3000/api/oauth/callback",

  // ─── Access control ────────────────────────────────────────────────────────
  /** Discord user snowflake IDs that get "admin" role on first login (comma-separated) */
  ownerDiscordId: process.env.OWNER_DISCORD_ID ?? "",
  ownerDiscordIds: (process.env.OWNER_DISCORD_ID ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),

  // ─── Runtime ──────────────────────────────────────────────────────────────
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: process.env.PORT ?? "3000",
} as const;
