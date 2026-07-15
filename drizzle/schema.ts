import {
  pgTable,
  serial,
  text,
  varchar,
  integer,
  timestamp,
  jsonb,
  pgEnum,
} from "drizzle-orm/pg-core";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const userRoleEnum = pgEnum("user_role", ["user", "admin"]);

export const cloneStatusEnum = pgEnum("clone_status", [
  "pending",
  "processing",
  "completed",
  "failed",
]);

export const logTypeEnum = pgEnum("log_type", [
  "info",
  "success",
  "error",
  "warning",
]);

// ─── Users ────────────────────────────────────────────────────────────────────

/**
 * One row per Discord account that has logged in.
 * `discordId` is the Discord user snowflake — unique and stable.
 */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  /** Discord user snowflake (e.g. "123456789012345678") */
  discordId: varchar("discord_id", { length: 64 }).notNull().unique(),
  username: text("username"),
  discriminator: varchar("discriminator", { length: 4 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: userRoleEnum("role").default("user").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  lastSignedIn: timestamp("last_signed_in", { withTimezone: true }).defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ─── Cloning requests ─────────────────────────────────────────────────────────

export const cloningRequests = pgTable("cloning_requests", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  sourceGuildId: varchar("source_guild_id", { length: 64 }).notNull(),
  targetGuildId: varchar("target_guild_id", { length: 64 }).notNull(),
  /** AES-encrypted Discord token */
  sourceToken: text("source_token").notNull(),
  /** AES-encrypted Discord token */
  targetToken: text("target_token").notNull(),
  status: cloneStatusEnum("status").default("pending").notNull(),
  options: jsonb("options").$type<{
    cloneName?: boolean;
    cloneIcon?: boolean;
    cloneRoles?: boolean;
    cloneChannels?: boolean;
    clonePermissions?: boolean;
    cloneEmojis?: boolean;
    cloneStickers?: boolean;
    deleteExistingChannels?: boolean;
    deleteExistingRoles?: boolean;
  }>(),
  progress: integer("progress").default(0),
  errorMessage: text("error_message"),
  /** Discord tag of who requested (e.g. "Username#0") */
  requestedBy: varchar("requested_by", { length: 64 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export type CloningRequest = typeof cloningRequests.$inferSelect;
export type InsertCloningRequest = typeof cloningRequests.$inferInsert;

// ─── Clone logs ───────────────────────────────────────────────────────────────

export const cloneLogs = pgTable("clone_logs", {
  id: serial("id").primaryKey(),
  requestId: integer("request_id").notNull(),
  type: logTypeEnum("type").notNull(),
  message: text("message").notNull(),
  step: varchar("step", { length: 128 }),
  timestamp: timestamp("timestamp", { withTimezone: true }).defaultNow().notNull(),
});

export type CloneLog = typeof cloneLogs.$inferSelect;
export type InsertCloneLog = typeof cloneLogs.$inferInsert;
