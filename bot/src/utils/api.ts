/**
 * Backend API Client — HOTH CLONER BOT
 *
 * Calls the server's internal bot API (/api/bot/*) to persist clone
 * requests and progress in the database.
 *
 * All calls are fire-and-forget safe: if the backend is unavailable
 * the bot keeps running and just logs a warning — persistence is
 * optional, in-memory queue still works.
 */

import { ENV } from '../config/env';
import { logger } from './logger';
import type { CloneOptions } from './queue';

const BASE = `${ENV.BACKEND_URL}/api/bot`;

const HEADERS = {
  'Content-Type': 'application/json',
  'x-bot-secret': ENV.BOT_API_SECRET,
};

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CreateRequestPayload {
  discordId: string;
  sourceGuildId: string;
  targetGuildId: string;
  /** Plain-text token — server will encrypt before storing */
  sourceToken: string;
  targetToken: string;
  options: CloneOptions;
  /** Discord user tag e.g. "Username#0000" */
  requestedBy: string;
}

export interface CreateRequestResult {
  /** DB auto-increment ID of the new row, or null if DB is unavailable */
  dbId: number | null;
}

export interface BotRequest {
  id: number;
  source_guild_id: string;
  target_guild_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  created_at: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function get(path: string): Promise<Response | null> {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: 'GET',
      headers: HEADERS,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => res.status.toString());
      logger.warn(`[API] GET ${path} → ${res.status}: ${text}`);
    }
    return res;
  } catch (err: any) {
    logger.warn(`[API] GET ${path} falhou (backend indisponível?): ${err.message}`);
    return null;
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function post(path: string, body: unknown): Promise<Response | null> {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => res.status.toString());
      logger.warn(`[API] POST ${path} → ${res.status}: ${text}`);
    }
    return res;
  } catch (err: any) {
    logger.warn(`[API] POST ${path} falhou (backend indisponível?): ${err.message}`);
    return null;
  }
}

async function patch(path: string, body: unknown): Promise<void> {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: 'PATCH',
      headers: HEADERS,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => res.status.toString());
      logger.warn(`[API] PATCH ${path} → ${res.status}: ${text}`);
    }
  } catch (err: any) {
    logger.warn(`[API] PATCH ${path} falhou (backend indisponível?): ${err.message}`);
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Register a new clone request in the database.
 * Returns the DB row ID so subsequent calls can reference it.
 */
export async function createCloneRequest(
  payload: CreateRequestPayload,
): Promise<CreateRequestResult> {
  const res = await post('/clone-requests', payload);
  if (!res || !res.ok) return { dbId: null };

  try {
    const json = await res.json() as { id?: number };
    return { dbId: json.id ?? null };
  } catch {
    return { dbId: null };
  }
}

/**
 * Update the status and progress of a clone request.
 */
export async function updateCloneStatus(
  dbId: number,
  status: 'pending' | 'processing' | 'completed' | 'failed',
  progress?: number,
  errorMessage?: string,
): Promise<void> {
  await patch(`/clone-requests/${dbId}/status`, {
    status,
    ...(progress !== undefined ? { progress } : {}),
    ...(errorMessage !== undefined ? { errorMessage } : {}),
  });
}

/**
 * Append a log line to a clone request.
 */
export async function addCloneLog(
  dbId: number,
  type: 'info' | 'success' | 'error' | 'warning',
  message: string,
  step?: string,
): Promise<void> {
  await post(`/clone-requests/${dbId}/logs`, {
    type,
    message,
    ...(step ? { step } : {}),
  });
}

/**
 * Fetch historical clone requests for a user by their Discord snowflake ID from DB.
 */
export async function getUserRequestsFromDb(discordId: string): Promise<BotRequest[]> {
  const res = await get(`/users/${discordId}/requests`);
  if (!res || !res.ok) return [];
  try {
    return await res.json() as BotRequest[];
  } catch {
    return [];
  }
}

/**
 * Fetch global queue stats from DB.
 */
export async function getQueueStatsFromDb(): Promise<{ pending: number; processing: number; completed: number; failed: number }> {
  const res = await get('/queue-stats');
  const defaultStats = { pending: 0, processing: 0, completed: 0, failed: 0 };
  if (!res || !res.ok) return defaultStats;
  try {
    return await res.json() as typeof defaultStats;
  } catch {
    return defaultStats;
  }
}
