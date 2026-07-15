/**
 * Database layer — powered by Supabase SDK
 *
 * All DB access goes through the Supabase REST API (no direct PostgreSQL connection).
 * Returns null when SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set so the
 * server can start without a DB (bot still works in-memory; SaaS features that
 * need persistence will return errors).
 */

import { getSupabase } from "./_core/supabase";
import { ENV } from "./_core/env";

// ─── Types ────────────────────────────────────────────────────────────────────
// camelCase to match existing usage throughout the server

export interface User {
  id: number;
  discordId: string;
  username: string | null;
  discriminator: string | null;
  email: string | null;
  avatar: string | null;
  role: "user" | "admin";
  createdAt: string;
  updatedAt: string;
  lastSignedIn: string;
}

export interface InsertUser {
  discordId: string;
  username?: string | null;
  discriminator?: string | null;
  email?: string | null;
  avatar?: string | null;
  role?: "user" | "admin";
  lastSignedIn?: Date;
  updatedAt?: Date;
}

// ─── Row mappers (snake_case DB → camelCase app) ──────────────────────────────

function rowToUser(row: Record<string, unknown>): User {
  return {
    id: row.id as number,
    discordId: row.discord_id as string,
    username: (row.username as string) ?? null,
    discriminator: (row.discriminator as string) ?? null,
    email: (row.email as string) ?? null,
    avatar: (row.avatar as string) ?? null,
    role: (row.role as "user" | "admin") ?? "user",
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    lastSignedIn: row.last_signed_in as string,
  };
}

// ─── User queries ─────────────────────────────────────────────────────────────

/**
 * Insert or update a user row by Discord ID.
 * Called on every successful Discord OAuth login.
 */
export async function upsertUser(user: InsertUser): Promise<User | null> {
  if (!user.discordId) throw new Error("discordId is required");

  const supabase = getSupabase();
  if (!supabase) {
    console.warn("[Database] Cannot upsert user — Supabase not available");
    return null;
  }

  const now = new Date().toISOString();
  const role: "user" | "admin" =
    ENV.ownerDiscordIds.includes(user.discordId) ? "admin" : (user.role ?? "user");

  const { data, error } = await supabase
    .from("users")
    .upsert(
      {
        discord_id: user.discordId,
        username: user.username ?? null,
        discriminator: user.discriminator ?? null,
        email: user.email ?? null,
        avatar: user.avatar ?? null,
        role,
        last_signed_in: now,
        updated_at: now,
      },
      { onConflict: "discord_id" }
    )
    .select()
    .single();

  if (error) {
    console.error("[Database] upsertUser error:", error.message);
    return null;
  }

  return rowToUser(data as Record<string, unknown>);
}

export async function getUserByDiscordId(discordId: string): Promise<User | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("discord_id", discordId)
    .single();

  if (error || !data) return null;

  return rowToUser(data as Record<string, unknown>);
}
