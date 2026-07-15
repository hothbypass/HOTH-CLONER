/**
 * System router
 * Provides health-check and metadata endpoints consumed by the frontend
 * (e.g. version, feature flags).
 */

import { publicProcedure, router } from "./trpc";

export const systemRouter = router({
  /** Simple health-check ping */
  ping: publicProcedure.query(() => ({
    ok: true,
    ts: new Date().toISOString(),
  })),
});
