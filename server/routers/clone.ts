/**
 * Clone router — tRPC procedures for cloning operations
 * All DB access via Supabase SDK (no direct PostgreSQL connection).
 */

import { z } from "zod";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { getSupabase } from "../_core/supabase";
import { encryptToken } from "../utils/encryption";

const cloneOptionsSchema = z.object({
  cloneName: z.boolean().optional().default(true),
  cloneIcon: z.boolean().optional().default(true),
  cloneRoles: z.boolean().optional().default(true),
  cloneChannels: z.boolean().optional().default(true),
  clonePermissions: z.boolean().optional().default(true),
  cloneEmojis: z.boolean().optional().default(true),
  cloneStickers: z.boolean().optional().default(true),
  deleteExistingChannels: z.boolean().optional().default(false),
  deleteExistingRoles: z.boolean().optional().default(false),
});

export const cloneRouter = router({
  /**
   * Create a new cloning request
   */
  create: protectedProcedure
    .input(
      z.object({
        sourceGuildId: z.string(),
        targetGuildId: z.string(),
        sourceToken: z.string(),
        targetToken: z.string(),
        options: cloneOptionsSchema,
        requestedBy: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const supabase = getSupabase();
      if (!supabase) throw new Error("Database not available");

      const { data, error } = await supabase
        .from("cloning_requests")
        .insert({
          user_id: ctx.user.id,
          source_guild_id: input.sourceGuildId,
          target_guild_id: input.targetGuildId,
          source_token: encryptToken(input.sourceToken),
          target_token: encryptToken(input.targetToken),
          status: "pending",
          options: input.options,
          progress: 0,
          requested_by: input.requestedBy,
        })
        .select("id")
        .single();

      if (error) throw new Error(error.message);
      return data;
    }),

  /**
   * Get cloning request by ID
   */
  getById: protectedProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ ctx, input }) => {
      const supabase = getSupabase();
      if (!supabase) throw new Error("Database not available");

      const { data, error } = await supabase
        .from("cloning_requests")
        .select("*")
        .eq("id", input.id)
        .single();

      if (error || !data) throw new Error("Request not found or unauthorized");
      if (data.user_id !== ctx.user.id) throw new Error("Request not found or unauthorized");

      return data;
    }),

  /**
   * Get user's cloning history
   */
  getHistory: protectedProcedure
    .input(z.object({ limit: z.number().min(1).max(100).default(20) }).optional())
    .query(async ({ ctx, input }) => {
      const supabase = getSupabase();
      if (!supabase) throw new Error("Database not available");

      const { data, error } = await supabase
        .from("cloning_requests")
        .select("*")
        .eq("user_id", ctx.user.id)
        .order("created_at", { ascending: false })
        .limit(input?.limit ?? 20);

      if (error) throw new Error(error.message);
      return data ?? [];
    }),

  /**
   * Get logs for a cloning request
   */
  getLogs: protectedProcedure
    .input(z.object({ requestId: z.number() }))
    .query(async ({ ctx, input }) => {
      const supabase = getSupabase();
      if (!supabase) throw new Error("Database not available");

      // Auth check: verify request belongs to the user
      const { data: request, error: reqErr } = await supabase
        .from("cloning_requests")
        .select("user_id")
        .eq("id", input.requestId)
        .single();

      if (reqErr || !request) throw new Error("Request not found or unauthorized");
      if (request.user_id !== ctx.user.id) throw new Error("Request not found or unauthorized");

      const { data, error } = await supabase
        .from("clone_logs")
        .select("*")
        .eq("request_id", input.requestId)
        .order("timestamp", { ascending: true });

      if (error) throw new Error(error.message);
      return data ?? [];
    }),

  /**
   * Update cloning request status — called by internal/bot flows
   */
  updateStatus: publicProcedure
    .input(
      z.object({
        id: z.number(),
        status: z.enum(["pending", "processing", "completed", "failed"]),
        progress: z.number().min(0).max(100).optional(),
        errorMessage: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const supabase = getSupabase();
      if (!supabase) throw new Error("Database not available");

      const updates: Record<string, unknown> = {
        status: input.status,
        updated_at: new Date().toISOString(),
      };
      if (input.progress !== undefined) updates.progress = input.progress;
      if (input.errorMessage !== undefined) updates.error_message = input.errorMessage;
      if (input.status === "completed") updates.completed_at = new Date().toISOString();

      const { error } = await supabase
        .from("cloning_requests")
        .update(updates)
        .eq("id", input.id);

      if (error) throw new Error(error.message);
      return { success: true };
    }),

  /**
   * Add log entry
   */
  addLog: publicProcedure
    .input(
      z.object({
        requestId: z.number(),
        type: z.enum(["info", "success", "error", "warning"]),
        message: z.string(),
        step: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const supabase = getSupabase();
      if (!supabase) throw new Error("Database not available");

      const { error } = await supabase.from("clone_logs").insert({
        request_id: input.requestId,
        type: input.type,
        message: input.message,
        step: input.step ?? null,
      });

      if (error) throw new Error(error.message);
      return { success: true };
    }),
});
