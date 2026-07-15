import { describe, it, expect } from "vitest";

describe("Discord Bot Token Validation", () => {
  it("bot token matches expected format when provided", () => {
    const token = process.env.DISCORD_BOT_TOKEN;
    if (!token) {
      console.warn("⚠ DISCORD_BOT_TOKEN not set — skipping format check");
      return;
    }
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  });

  it("guild and channel IDs are numeric strings when provided", () => {
    const guildId = process.env.DISCORD_TARGET_GUILD_ID;
    const channelId = process.env.DISCORD_LOGS_CHANNEL_ID;

    if (!guildId || !channelId) {
      console.warn(
        "⚠ DISCORD_TARGET_GUILD_ID / DISCORD_LOGS_CHANNEL_ID not set — skipping ID format check"
      );
      return;
    }
    expect(guildId).toMatch(/^\d+$/);
    expect(channelId).toMatch(/^\d+$/);
  });

  it("bot authenticates with Discord API when token is provided", async () => {
    const token = process.env.DISCORD_BOT_TOKEN;
    if (!token) {
      console.warn("⚠ DISCORD_BOT_TOKEN not set — skipping live API check");
      return;
    }

    const response = await fetch("https://discord.com/api/v10/users/@me", {
      headers: { Authorization: `Bot ${token}` },
    });

    expect(response.ok).toBe(true);
    const data = await response.json();
    expect(data.bot).toBe(true);
    console.log(`✓ Bot authenticated: ${data.username}#${data.discriminator}`);
  }, 15_000);
});
