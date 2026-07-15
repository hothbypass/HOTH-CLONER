/**
 * Blacklist Manager — HOTH CLONER BOT
 *
 * Checks source/target guild IDs against a persistent blacklist stored in Supabase.
 * An in-memory Set is used as a cache to avoid a DB round-trip on every clone request.
 */

import { logger } from './logger';
import { ENV } from '../config/env';

const BASE = ENV.BACKEND_URL;
const HEADERS = {
  'Content-Type': 'application/json',
  'x-bot-secret': ENV.BOT_API_SECRET,
};

// ─── In-memory cache ─────────────────────────────────────────────────────────

const blacklistCache = new Set<string>();
let cacheLoaded = false;

// ─── API Helpers ──────────────────────────────────────────────────────────────

async function apiFetch(path: string, options?: RequestInit): Promise<Response | null> {
  try {
    return await fetch(`${BASE}/api/bot${path}`, { ...options, headers: HEADERS });
  } catch {
    return null;
  }
}

// ─── Cache hydration ──────────────────────────────────────────────────────────

export async function loadBlacklist(): Promise<void> {
  const res = await apiFetch('/blacklist');
  if (!res || !res.ok) {
    logger.warn('[BLACKLIST] Não foi possível carregar a blacklist do servidor.');
    return;
  }
  try {
    const data = (await res.json()) as { guild_id: string }[];
    blacklistCache.clear();
    for (const row of data) blacklistCache.add(row.guild_id);
    cacheLoaded = true;
    logger.info(`[BLACKLIST] ${blacklistCache.size} servidor(es) na blacklist.`);
  } catch {
    logger.warn('[BLACKLIST] Resposta inválida ao carregar blacklist.');
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns true if the given guild ID is blacklisted.
 * Loads cache on first call if not yet loaded.
 */
export async function isBlacklisted(guildId: string): Promise<boolean> {
  if (!cacheLoaded) await loadBlacklist();
  return blacklistCache.has(guildId);
}

/**
 * Add a guild to the blacklist (persists to DB and updates cache).
 */
export async function addToBlacklist(
  guildId: string,
  reason: string,
  addedBy: string,
): Promise<{ ok: boolean; alreadyExists?: boolean }> {
  const res = await apiFetch('/blacklist', {
    method: 'POST',
    body: JSON.stringify({ guildId, reason, addedBy }),
  });

  if (!res) return { ok: false };
  if (res.status === 409) return { ok: false, alreadyExists: true };
  if (!res.ok) return { ok: false };

  blacklistCache.add(guildId);
  return { ok: true };
}

/**
 * Remove a guild from the blacklist (persists to DB and updates cache).
 */
export async function removeFromBlacklist(guildId: string): Promise<boolean> {
  const res = await apiFetch(`/blacklist/${guildId}`, { method: 'DELETE' });
  if (!res || !res.ok) return false;
  blacklistCache.delete(guildId);
  return true;
}

/**
 * List all blacklisted guilds from DB.
 */
export async function listBlacklist(): Promise<
  { guild_id: string; reason: string | null; added_by: string | null; created_at: string }[]
> {
  const res = await apiFetch('/blacklist');
  if (!res || !res.ok) return [];
  try {
    return (await res.json()) as { guild_id: string; reason: string | null; added_by: string | null; created_at: string }[];
  } catch {
    return [];
  }
}
