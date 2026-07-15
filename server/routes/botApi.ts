/**
 * Internal Bot API
 *
 * HTTP endpoints called by the Discord bot to persist clone
 * requests and progress updates in the database via Supabase SDK.
 *
 * All routes are protected by the x-bot-secret header.
 */

import type { Request, Response, Router } from "express";
import { Router as createRouter } from "express";
import { getSupabase } from "../_core/supabase";
import { ENV } from "../_core/env";
import { encryptToken } from "../utils/encryption";
import { getLocalBlacklist, saveLocalBlacklist } from "../utils/localBlacklist";

// ─── Auth middleware ──────────────────────────────────────────────────────────

function requireBotSecret(req: Request, res: Response, next: () => void) {
  const provided = req.headers["x-bot-secret"];
  if (!provided || provided !== ENV.botApiSecret) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const botApiRouter: Router = createRouter();
botApiRouter.use(requireBotSecret);

/**
 * POST /api/bot/clone-requests
 * Register a new clone request in Supabase.
 */
botApiRouter.post("/clone-requests", async (req, res) => {
  const {
    discordId,
    sourceGuildId,
    targetGuildId,
    sourceToken,
    targetToken,
    options,
    requestedBy,
  } = req.body as {
    discordId: string;
    sourceGuildId: string;
    targetGuildId: string;
    sourceToken: string;
    targetToken: string;
    options: Record<string, boolean>;
    requestedBy: string;
  };

  const supabase = getSupabase();
  if (!supabase) {
    res.status(503).json({ error: "Database not available" });
    return;
  }

  try {
    // 1. Get or create numeric user ID for the discordId
    const { data: user, error: userErr } = await supabase
      .from("users")
      .upsert(
        {
          discord_id: discordId,
          username: requestedBy.split("#")[0],
          role: "user",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "discord_id" }
      )
      .select("id")
      .single();

    if (userErr || !user) {
      throw new Error(userErr?.message || "Failed to resolve or upsert user");
    }

    const { data, error } = await supabase
      .from("cloning_requests")
      .insert({
        user_id: user.id,
        source_guild_id: sourceGuildId,
        target_guild_id: targetGuildId,
        source_token: encryptToken(sourceToken),
        target_token: encryptToken(targetToken),
        status: "pending",
        options,
        progress: 0,
        requested_by: requestedBy,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);
    res.status(201).json({ id: data?.id ?? null });
  } catch (err: any) {
    console.error("[BotAPI] Failed to create clone request:", err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/bot/clone-requests/:id/status
 * Update status and progress of a clone request.
 */
botApiRouter.patch("/clone-requests/:id/status", async (req, res) => {
  const id = Number(req.params.id);
  const { status, progress, errorMessage } = req.body as {
    status: "pending" | "processing" | "completed" | "failed";
    progress?: number;
    errorMessage?: string;
  };

  const supabase = getSupabase();
  if (!supabase) {
    res.status(503).json({ error: "Database not available" });
    return;
  }

  try {
    const updates: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (progress !== undefined) updates.progress = progress;
    if (errorMessage !== undefined) updates.error_message = errorMessage;
    if (status === "completed") updates.completed_at = new Date().toISOString();

    const { error } = await supabase
      .from("cloning_requests")
      .update(updates)
      .eq("id", id);

    if (error) throw new Error(error.message);
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[BotAPI] Failed to update status:", err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/bot/clone-requests/:id/logs
 * Append a log entry to a clone request.
 */
botApiRouter.post("/clone-requests/:id/logs", async (req, res) => {
  const requestId = Number(req.params.id);
  const { type, message, step } = req.body as {
    type: "info" | "success" | "error" | "warning";
    message: string;
    step?: string;
  };

  const supabase = getSupabase();
  if (!supabase) {
    // DB is optional — still return success so the bot doesn't crash
    res.json({ ok: true, persisted: false });
    return;
  }

  try {
    const { error } = await supabase.from("clone_logs").insert({
      request_id: requestId,
      type,
      message,
      step: step ?? null,
    });

    if (error) throw new Error(error.message);
    res.json({ ok: true, persisted: true });
  } catch (err: any) {
    console.error("[BotAPI] Failed to insert log:", err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/bot/users/:discordId/requests
 * Get historical clone requests for a user by their Discord snowflake ID.
 */
botApiRouter.get("/users/:discordId/requests", async (req, res) => {
  const discordId = req.params.discordId;
  const supabase = getSupabase();
  if (!supabase) {
    res.status(503).json({ error: "Database not available" });
    return;
  }

  try {
    const { data: user } = await supabase
      .from("users")
      .select("id")
      .eq("discord_id", discordId)
      .single();

    if (!user) {
      res.json([]);
      return;
    }

    const { data: requests, error } = await supabase
      .from("cloning_requests")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) throw error;
    res.json(requests || []);
  } catch (err: any) {
    console.error("[BotAPI] Failed to get user requests:", err.message);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/bot/queue-stats
 * Get global queue statistics.
 */
botApiRouter.get("/queue-stats", async (req, res) => {
  const supabase = getSupabase();
  if (!supabase) {
    res.status(503).json({ error: "Database not available" });
    return;
  }

  try {
    const { data: requests, error } = await supabase
      .from("cloning_requests")
      .select("status");

    if (error) throw error;

    const stats = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
    };

    if (requests) {
      for (const r of requests) {
        if (r.status in stats) {
          stats[r.status as keyof typeof stats]++;
        }
      }
    }

    res.json(stats);
  } catch (err: any) {
    console.error("[BotAPI] Failed to get queue stats:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Blacklist Endpoints ──────────────────────────────────────────────────────

/**
 * GET /api/bot/blacklist
 * Return all blacklisted guilds.
 */
botApiRouter.get("/blacklist", async (_req, res) => {
  const supabase = getSupabase();
  if (!supabase) {
    res.json(getLocalBlacklist());
    return;
  }
  const { data, error } = await supabase
    .from("blacklisted_guilds")
    .select("guild_id, reason, added_by, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    console.warn("[Database] Blacklist table error, falling back to local file:", error.message);
    res.json(getLocalBlacklist());
    return;
  }
  res.json(data ?? []);
});

/**
 * GET /api/bot/blacklist/check/:guildId
 * Check if a specific guild ID is blacklisted.
 */
botApiRouter.get("/blacklist/check/:guildId", async (req, res) => {
  const guildId = req.params.guildId;
  const supabase = getSupabase();
  if (!supabase) {
    const local = getLocalBlacklist();
    const entry = local.find(e => e.guild_id === guildId);
    res.json({ blacklisted: !!entry, reason: entry?.reason ?? null });
    return;
  }
  const { data, error } = await supabase
    .from("blacklisted_guilds")
    .select("guild_id, reason")
    .eq("guild_id", guildId)
    .maybeSingle();
  if (error) {
    console.warn("[Database] Blacklist table error, falling back to local file:", error.message);
    const local = getLocalBlacklist();
    const entry = local.find(e => e.guild_id === guildId);
    res.json({ blacklisted: !!entry, reason: entry?.reason ?? null });
    return;
  }
  res.json({ blacklisted: !!data, reason: data?.reason ?? null });
});

/**
 * POST /api/bot/blacklist
 * Add a guild to the blacklist.
 */
botApiRouter.post("/blacklist", async (req, res) => {
  const { guildId, reason, addedBy } = req.body as {
    guildId: string;
    reason?: string;
    addedBy?: string;
  };
  if (!guildId) { res.status(400).json({ error: "guildId is required" }); return; }

  const supabase = getSupabase();
  if (!supabase) {
    const local = getLocalBlacklist();
    if (local.some(e => e.guild_id === guildId)) {
      res.status(409).json({ error: "Already blacklisted" });
      return;
    }
    local.push({
      guild_id: guildId,
      reason: reason ?? null,
      added_by: addedBy ?? null,
      created_at: new Date().toISOString()
    });
    saveLocalBlacklist(local);
    res.status(201).json({ ok: true });
    return;
  }

  const { error } = await supabase.from("blacklisted_guilds").insert({
    guild_id: guildId,
    reason: reason ?? null,
    added_by: addedBy ?? null,
  });

  if (error) {
    if (error.code === "23505") { res.status(409).json({ error: "Already blacklisted" }); return; }
    console.warn("[Database] Blacklist table error, falling back to local file:", error.message);
    
    // Local fallback
    const local = getLocalBlacklist();
    if (local.some(e => e.guild_id === guildId)) {
      res.status(409).json({ error: "Already blacklisted" });
      return;
    }
    local.push({
      guild_id: guildId,
      reason: reason ?? null,
      added_by: addedBy ?? null,
      created_at: new Date().toISOString()
    });
    saveLocalBlacklist(local);
    res.status(201).json({ ok: true });
    return;
  }
  res.status(201).json({ ok: true });
});

/**
 * DELETE /api/bot/blacklist/:guildId
 * Remove a guild from the blacklist.
 */
botApiRouter.delete("/blacklist/:guildId", async (req, res) => {
  const guildId = req.params.guildId;
  const supabase = getSupabase();
  if (!supabase) {
    const local = getLocalBlacklist();
    const index = local.findIndex(e => e.guild_id === guildId);
    if (index === -1) { res.status(404).json({ error: "Not found" }); return; }
    local.splice(index, 1);
    saveLocalBlacklist(local);
    res.json({ ok: true });
    return;
  }
  const { error, count } = await supabase
    .from("blacklisted_guilds")
    .delete({ count: "exact" })
    .eq("guild_id", guildId);
  if (error) {
    console.warn("[Database] Blacklist table error, falling back to local file:", error.message);
    const local = getLocalBlacklist();
    const index = local.findIndex(e => e.guild_id === guildId);
    if (index === -1) { res.status(404).json({ error: "Not found" }); return; }
    local.splice(index, 1);
    saveLocalBlacklist(local);
    res.json({ ok: true });
    return;
  }
  if (!count || count === 0) {
    // If not found in DB, check local just in case
    const local = getLocalBlacklist();
    const index = local.findIndex(e => e.guild_id === guildId);
    if (index === -1) { res.status(404).json({ error: "Not found" }); return; }
    local.splice(index, 1);
    saveLocalBlacklist(local);
    res.json({ ok: true });
    return;
  }
  res.json({ ok: true });
});
