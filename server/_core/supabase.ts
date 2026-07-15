/**
 * Supabase client — server-side singleton
 *
 * Uses the SERVICE_ROLE key which bypasses Row Level Security.
 * Never expose this key to the client/browser.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ENV } from "./env";

let _client: SupabaseClient | null = null;

/**
 * Returns a lazily-initialised Supabase client.
 * Returns null if SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set,
 * so the server can start without a DB (bot still works in-memory).
 */
export function getSupabase(): SupabaseClient | null {
  if (_client) return _client;

  const { supabaseUrl, supabaseServiceRoleKey } = ENV;
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    console.warn(
      "[Supabase] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set — running without database"
    );
    return null;
  }

  _client = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      // Server-side: no browser session persistence
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return _client;
}
