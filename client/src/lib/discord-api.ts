/**
 * Discord API Library — Discord Cloner Pro
 * Handles all Discord REST API calls via user token
 * All requests go through the Discord API directly from the browser
 */

const DISCORD_API = "https://discord.com/api/v10";

export interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
  description: string | null;
  region?: string;
  afk_channel_id: string | null;
  afk_timeout: number;
  verification_level: number;
  default_message_notifications: number;
  explicit_content_filter: number;
  system_channel_id: string | null;
  system_channel_flags: number;
  rules_channel_id: string | null;
  public_updates_channel_id: string | null;
  preferred_locale: string;
  features: string[];
  premium_tier: number;
  nsfw_level: number;
  mfa_level: number;
}

export interface DiscordRole {
  id: string;
  name: string;
  color: number;
  hoist: boolean;
  icon?: string | null;
  unicode_emoji?: string | null;
  position: number;
  permissions: string;
  managed: boolean;
  mentionable: boolean;
}

export interface DiscordChannel {
  id: string;
  type: number;
  name: string | null;
  position?: number;
  permission_overwrites?: PermissionOverwrite[];
  topic?: string | null;
  nsfw?: boolean;
  bitrate?: number;
  user_limit?: number;
  rate_limit_per_user?: number;
  parent_id?: string | null;
  default_auto_archive_duration?: number;
  flags?: number;
  available_tags?: ForumTag[];
  default_reaction_emoji?: { emoji_id: string | null; emoji_name: string | null } | null;
  default_sort_order?: number | null;
  default_forum_layout?: number;
  default_thread_rate_limit_per_user?: number;
  video_quality_mode?: number;
  rtc_region?: string | null;
}

export interface PermissionOverwrite {
  id: string;
  type: number; // 0 = role, 1 = member
  allow: string;
  deny: string;
}

export interface ForumTag {
  id: string;
  name: string;
  moderated: boolean;
  emoji_id: string | null;
  emoji_name: string | null;
}

export interface DiscordEmoji {
  id: string | null;
  name: string | null;
  roles?: string[];
  require_colons?: boolean;
  managed?: boolean;
  animated?: boolean;
  available?: boolean;
}

export interface DiscordSticker {
  id: string;
  name: string;
  description: string | null;
  tags: string;
  type: number;
  format_type: number;
  available?: boolean;
}

export interface ServerSnapshot {
  guild: DiscordGuild;
  roles: DiscordRole[];
  channels: DiscordChannel[];
  emojis: DiscordEmoji[];
  stickers: DiscordSticker[];
  capturedAt: string;
}

// Channel type constants
export const CHANNEL_TYPES = {
  GUILD_TEXT: 0,
  GUILD_VOICE: 2,
  GUILD_CATEGORY: 4,
  GUILD_ANNOUNCEMENT: 5,
  GUILD_STAGE_VOICE: 13,
  GUILD_FORUM: 15,
  GUILD_MEDIA: 16,
} as const;

export const CHANNEL_TYPE_NAMES: Record<number, string> = {
  0: "Texto",
  2: "Voz",
  4: "Categoria",
  5: "Anúncios",
  13: "Palco",
  15: "Fórum",
  16: "Mídia",
};

async function discordFetch(token: string, path: string): Promise<Response> {
  const response = await fetch(`${DISCORD_API}${path}`, {
    headers: {
      Authorization: token,
      "Content-Type": "application/json",
    },
  });
  return response;
}

async function discordPost(token: string, path: string, body: unknown): Promise<Response> {
  const response = await fetch(`${DISCORD_API}${path}`, {
    method: "POST",
    headers: {
      Authorization: token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  return response;
}

async function discordPatch(token: string, path: string, body: unknown): Promise<Response> {
  const response = await fetch(`${DISCORD_API}${path}`, {
    method: "PATCH",
    headers: {
      Authorization: token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  return response;
}

async function discordDelete(token: string, path: string): Promise<Response> {
  const response = await fetch(`${DISCORD_API}${path}`, {
    method: "DELETE",
    headers: {
      Authorization: token,
      "Content-Type": "application/json",
    },
  });
  return response;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function handleRateLimit(response: Response): Promise<void> {
  if (response.status === 429) {
    const data = await response.clone().json();
    const retryAfter = (data.retry_after || 1) * 1000;
    await sleep(retryAfter + 100);
  }
}

export async function validateToken(token: string): Promise<{ valid: boolean; username?: string; id?: string }> {
  const res = await discordFetch(token, "/users/@me");
  if (res.ok) {
    const data = await res.json();
    return { valid: true, username: data.username, id: data.id };
  }
  return { valid: false };
}

export async function getGuild(token: string, guildId: string): Promise<DiscordGuild> {
  const res = await discordFetch(token, `/guilds/${guildId}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Erro ao buscar servidor: ${err.message || res.status}`);
  }
  return res.json();
}

export async function getGuildRoles(token: string, guildId: string): Promise<DiscordRole[]> {
  const res = await discordFetch(token, `/guilds/${guildId}/roles`);
  if (!res.ok) throw new Error(`Erro ao buscar cargos: ${res.status}`);
  return res.json();
}

export async function getGuildChannels(token: string, guildId: string): Promise<DiscordChannel[]> {
  const res = await discordFetch(token, `/guilds/${guildId}/channels`);
  if (!res.ok) throw new Error(`Erro ao buscar canais: ${res.status}`);
  return res.json();
}

export async function getGuildEmojis(token: string, guildId: string): Promise<DiscordEmoji[]> {
  const res = await discordFetch(token, `/guilds/${guildId}/emojis`);
  if (!res.ok) throw new Error(`Erro ao buscar emojis: ${res.status}`);
  return res.json();
}

export async function getGuildStickers(token: string, guildId: string): Promise<DiscordSticker[]> {
  const res = await discordFetch(token, `/guilds/${guildId}/stickers`);
  if (!res.ok) return []; // stickers may not be available
  return res.json();
}

export async function captureServerSnapshot(
  token: string,
  guildId: string,
  onProgress?: (step: string, detail?: string) => void
): Promise<ServerSnapshot> {
  onProgress?.("Conectando ao servidor...");
  const guild = await getGuild(token, guildId);

  onProgress?.("Lendo cargos...", `Servidor: ${guild.name}`);
  const roles = await getGuildRoles(token, guildId);

  onProgress?.("Lendo canais e fóruns...", `${roles.length} cargos encontrados`);
  const channels = await getGuildChannels(token, guildId);

  onProgress?.("Lendo emojis personalizados...", `${channels.length} canais encontrados`);
  const emojis = await getGuildEmojis(token, guildId);

  onProgress?.("Lendo stickers...", `${emojis.length} emojis encontrados`);
  const stickers = await getGuildStickers(token, guildId);

  onProgress?.("Snapshot completo!", `${stickers.length} stickers encontrados`);

  return {
    guild,
    roles,
    channels,
    emojis,
    stickers,
    capturedAt: new Date().toISOString(),
  };
}

// ─── CLONING FUNCTIONS ───────────────────────────────────────────────────────

export interface CloneOptions {
  cloneName: boolean;
  cloneIcon: boolean;
  cloneRoles: boolean;
  cloneChannels: boolean;
  clonePermissions: boolean;
  cloneEmojis: boolean;
  cloneStickers: boolean;
  deleteExistingChannels: boolean;
  deleteExistingRoles: boolean;
}

export interface CloneProgress {
  step: string;
  detail?: string;
  percent: number;
  log: string;
  type: "info" | "success" | "error" | "warning";
}

async function getOrCreateTemplate(token: string, guildId: string): Promise<string | null> {
  try {
    const res = await discordPost(token, `/guilds/${guildId}/templates`, {
      name: "Hoth Cloner Template",
      description: "Template gerado automaticamente pelo HOTH CLONER",
    });
    if (res.ok) {
      const data = await res.json();
      return data.code;
    }
    const getRes = await discordFetch(token, `/guilds/${guildId}/templates`);
    if (getRes.ok) {
      const data = await getRes.json();
      if (Array.isArray(data) && data.length > 0) {
        const syncRes = await fetch(`${DISCORD_API}/guilds/${guildId}/templates/${data[0].code}`, {
          method: "PUT",
          headers: {
            Authorization: token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: "Hoth Cloner Template",
            description: "Template gerado automaticamente pelo HOTH CLONER",
          }),
        });
        if (syncRes.ok) {
          const syncData = await syncRes.json();
          return syncData.code;
        }
        return data[0].code;
      }
    }
  } catch (e) {
    console.error("Error generating template:", e);
  }
  return null;
}

type ProgressCallback = (progress: CloneProgress) => void;

export async function cloneServer(
  token: string,
  snapshot: ServerSnapshot,
  targetGuildId: string,
  options: CloneOptions,
  onProgress: ProgressCallback
): Promise<string | null> {
  const log = (step: string, detail: string, percent: number, type: CloneProgress["type"] = "info") => {
    onProgress({ step, detail, percent, log: `[${new Date().toLocaleTimeString()}] ${detail}`, type });
  };

  let totalSteps = 0;
  if (options.cloneName) totalSteps++;
  if (options.deleteExistingChannels) totalSteps++;
  if (options.deleteExistingRoles) totalSteps++;
  if (options.cloneRoles) totalSteps += snapshot.roles.length;
  if (options.cloneChannels) totalSteps += snapshot.channels.length;
  if (options.cloneEmojis) totalSteps += snapshot.emojis.length;
  if (options.cloneStickers) totalSteps += snapshot.stickers.length;

  let currentStep = 0;
  const pct = () => Math.round((currentStep / Math.max(totalSteps, 1)) * 100);

  // ── 1. Clone server name & icon ──────────────────────────────────────────
  const guildPatch: Record<string, unknown> = {};

  if (options.cloneName && snapshot.guild.name) {
    guildPatch.name = snapshot.guild.name;
  }

  if (options.cloneIcon && snapshot.guild.icon) {
    try {
      const iconHash = snapshot.guild.icon;
      const ext = iconHash.startsWith("a_") ? "gif" : "png";
      const iconUrl = `https://cdn.discordapp.com/icons/${snapshot.guild.id}/${iconHash}.${ext}?size=1024`;
      const iconRes = await fetch(iconUrl);
      if (iconRes.ok) {
        const blob = await iconRes.blob();
        const reader = new FileReader();
        const base64 = await new Promise<string>((resolve) => {
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
        guildPatch.icon = base64;
        log("Ícone", "Ícone do servidor baixado com sucesso", pct(), "info");
      } else {
        log("Ícone", `Não foi possível baixar o ícone (${iconRes.status})`, pct(), "warning");
      }
    } catch {
      log("Ícone", "Não foi possível copiar o ícone (ignorando)", pct(), "warning");
    }
  }

  if (Object.keys(guildPatch).length > 0) {
    const res = await discordPatch(token, `/guilds/${targetGuildId}`, guildPatch);
    if (res.ok) {
      const parts = [];
      if (guildPatch.name) parts.push(`nome: ${guildPatch.name}`);
      if (guildPatch.icon) parts.push("ícone");
      log("Configurações", `✓ Aplicado: ${parts.join(", ")}`, pct(), "success");
    } else {
      const errData = await res.json().catch(() => ({}));
      log("Configurações", `⚠ Erro ao aplicar: ${errData.message || res.status}`, pct(), "warning");
    }
  }

  if (options.cloneName) currentStep++;


  // ── 2. Delete existing channels ──────────────────────────────────────────
  if (options.deleteExistingChannels) {
    log("Limpeza", "Removendo canais existentes...", pct(), "info");
    const existingChannels = await getGuildChannels(token, targetGuildId);
    for (const ch of existingChannels) {
      await discordDelete(token, `/channels/${ch.id}`);
      await sleep(300);
    }
    log("Limpeza", `✓ ${existingChannels.length} canais removidos`, pct(), "success");
    currentStep++;
  }

  // ── 3. Delete existing roles (except @everyone) ──────────────────────────
  if (options.deleteExistingRoles) {
    log("Limpeza", "Removendo cargos existentes...", pct(), "info");
    const existingRoles = await getGuildRoles(token, targetGuildId);
    const deletableRoles = existingRoles.filter((r) => r.name !== "@everyone" && !r.managed);
    for (const role of deletableRoles) {
      const res = await discordDelete(token, `/guilds/${targetGuildId}/roles/${role.id}`);
      if (res.status === 429) await handleRateLimit(res);
      await sleep(300);
    }
    log("Limpeza", `✓ ${deletableRoles.length} cargos removidos`, pct(), "success");
    currentStep++;
  }

  // ── 4. Clone roles ────────────────────────────────────────────────────────
  const roleIdMap: Record<string, string> = {};
  if (options.cloneRoles) {
    const sortedRoles = [...snapshot.roles]
      .filter((r) => r.name !== "@everyone")
      .sort((a, b) => a.position - b.position);

    for (const role of sortedRoles) {
      log("Cargos", `Criando cargo: ${role.name}`, pct(), "info");
      const body: Record<string, unknown> = {
        name: role.name,
        color: role.color,
        hoist: role.hoist,
        mentionable: role.mentionable,
        permissions: role.permissions,
      };
      if (role.unicode_emoji) body.unicode_emoji = role.unicode_emoji;

      let res = await discordPost(token, `/guilds/${targetGuildId}/roles`, body);
      if (res.status === 429) {
        await handleRateLimit(res);
        res = await discordPost(token, `/guilds/${targetGuildId}/roles`, body);
      }
      if (res.ok) {
        const newRole = await res.json();
        roleIdMap[role.id] = newRole.id;
        log("Cargos", `✓ Cargo criado: ${role.name}`, pct(), "success");
      } else {
        log("Cargos", `⚠ Erro ao criar cargo: ${role.name}`, pct(), "warning");
      }
      currentStep++;
      await sleep(350);
    }
  }

  // ── 5. Clone channels & categories ───────────────────────────────────────
  if (options.cloneChannels) {
    const channelIdMap: Record<string, string> = {};

    // Sort: categories first, then others
    const categories = snapshot.channels
      .filter((c) => c.type === CHANNEL_TYPES.GUILD_CATEGORY)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    const nonCategories = snapshot.channels
      .filter((c) => c.type !== CHANNEL_TYPES.GUILD_CATEGORY)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    const buildOverwrites = (overwrites?: PermissionOverwrite[]) => {
      if (!options.clonePermissions || !overwrites) return [];
      return overwrites
        .map((ow) => {
          let mappedId = ow.id;
          if (ow.type === 0) { // Role
            if (ow.id === snapshot.guild.id) {
              mappedId = targetGuildId; // Map source @everyone to target @everyone
            } else {
              mappedId = roleIdMap[ow.id];
            }
          }
          if (!mappedId) return null; // Skip if the role doesn't exist on the target server
          return {
            id: mappedId,
            type: ow.type,
            allow: ow.allow,
            deny: ow.deny,
          };
        })
        .filter(Boolean) as any[];
    };

    // Create categories first
    for (const cat of categories) {
      log("Canais", `Criando categoria: ${cat.name}`, pct(), "info");
      const body: Record<string, unknown> = {
        name: cat.name,
        type: cat.type,
        position: cat.position,
        permission_overwrites: buildOverwrites(cat.permission_overwrites),
      };
      let res = await discordPost(token, `/guilds/${targetGuildId}/channels`, body);
      if (res.status === 429) {
        await handleRateLimit(res);
        res = await discordPost(token, `/guilds/${targetGuildId}/channels`, body);
      }
      if (res.ok) {
        const newCh = await res.json();
        channelIdMap[cat.id] = newCh.id;
        log("Canais", `✓ Categoria criada: ${cat.name}`, pct(), "success");
      } else {
        log("Canais", `⚠ Erro ao criar categoria: ${cat.name}`, pct(), "warning");
      }
      currentStep++;
      await sleep(350);
    }

    // Create channels
    for (const ch of nonCategories) {
      const typeName = CHANNEL_TYPE_NAMES[ch.type] || `Tipo ${ch.type}`;
      log("Canais", `Criando canal ${typeName}: ${ch.name}`, pct(), "info");

      const body: Record<string, unknown> = {
        name: ch.name,
        type: ch.type,
        position: ch.position,
        permission_overwrites: buildOverwrites(ch.permission_overwrites),
      };

      if (ch.parent_id && channelIdMap[ch.parent_id]) {
        body.parent_id = channelIdMap[ch.parent_id];
      }
      if (ch.topic) body.topic = ch.topic;
      if (ch.nsfw !== undefined) body.nsfw = ch.nsfw;
      if (ch.rate_limit_per_user) body.rate_limit_per_user = ch.rate_limit_per_user;
      if (ch.default_auto_archive_duration) body.default_auto_archive_duration = ch.default_auto_archive_duration;
      if (ch.default_thread_rate_limit_per_user) body.default_thread_rate_limit_per_user = ch.default_thread_rate_limit_per_user;

      // Voice channel settings
      if (ch.type === CHANNEL_TYPES.GUILD_VOICE || ch.type === CHANNEL_TYPES.GUILD_STAGE_VOICE) {
        if (ch.bitrate) body.bitrate = ch.bitrate;
        if (ch.user_limit !== undefined) body.user_limit = ch.user_limit;
        if (ch.rtc_region) body.rtc_region = ch.rtc_region;
        if (ch.video_quality_mode) body.video_quality_mode = ch.video_quality_mode;
      }

      // Forum channel settings
      if (ch.type === CHANNEL_TYPES.GUILD_FORUM || ch.type === CHANNEL_TYPES.GUILD_MEDIA) {
        if (ch.available_tags && ch.available_tags.length > 0) {
          body.available_tags = ch.available_tags.map((t) => ({
            name: t.name,
            moderated: t.moderated,
            emoji_id: t.emoji_id,
            emoji_name: t.emoji_name,
          }));
        }
        if (ch.default_sort_order !== undefined && ch.default_sort_order !== null) {
          body.default_sort_order = ch.default_sort_order;
        }
        if (ch.default_forum_layout !== undefined) {
          body.default_forum_layout = ch.default_forum_layout;
        }
        if (ch.default_reaction_emoji) {
          body.default_reaction_emoji = ch.default_reaction_emoji;
        }
      }

      let res = await discordPost(token, `/guilds/${targetGuildId}/channels`, body);
      if (res.status === 429) {
        await handleRateLimit(res);
        res = await discordPost(token, `/guilds/${targetGuildId}/channels`, body);
      }
      if (res.ok) {
        const newCh = await res.json();
        channelIdMap[ch.id] = newCh.id;
        log("Canais", `✓ Canal criado: ${ch.name}`, pct(), "success");
      } else {
        if (ch.type === CHANNEL_TYPES.GUILD_ANNOUNCEMENT) {
          log("Canais", `Recurso de comunidade ausente. Recriando como canal de texto comum: ${ch.name}`, pct(), "info");
          body.type = CHANNEL_TYPES.GUILD_TEXT;
          res = await discordPost(token, `/guilds/${targetGuildId}/channels`, body);
          if (res.status === 429) {
            await handleRateLimit(res);
            res = await discordPost(token, `/guilds/${targetGuildId}/channels`, body);
          }
          if (res.ok) {
            const newCh = await res.json();
            channelIdMap[ch.id] = newCh.id;
            log("Canais", `✓ Canal de anúncios recriado como texto: ${ch.name}`, pct(), "success");
            currentStep++;
            await sleep(350);
            continue;
          }
        }
        const errData = await res.json().catch(() => ({}));
        log("Canais", `⚠ Erro ao criar canal ${ch.name}: ${errData.message || res.status}`, pct(), "warning");
      }
      currentStep++;
      await sleep(350);
    }
  }

  // ── 6. Clone emojis ───────────────────────────────────────────────────────
  if (options.cloneEmojis && snapshot.emojis.length > 0) {
    for (const emoji of snapshot.emojis) {
      if (!emoji.id || !emoji.name) { currentStep++; continue; }
      log("Emojis", `Copiando emoji: ${emoji.name}`, pct(), "info");
      try {
        const ext = emoji.animated ? "gif" : "png";
        const emojiUrl = `https://cdn.discordapp.com/emojis/${emoji.id}.${ext}?size=128`;
        const emojiRes = await fetch(emojiUrl);
        if (!emojiRes.ok) { currentStep++; continue; }
        const blob = await emojiRes.blob();
        const reader = new FileReader();
        const base64 = await new Promise<string>((resolve) => {
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
        const body = { name: emoji.name, image: base64 };
        let res = await discordPost(token, `/guilds/${targetGuildId}/emojis`, body);
        if (res.status === 429) {
          await handleRateLimit(res);
          res = await discordPost(token, `/guilds/${targetGuildId}/emojis`, body);
        }
        if (res.ok) {
          log("Emojis", `✓ Emoji copiado: :${emoji.name}:`, pct(), "success");
        } else {
          const errData = await res.json().catch(() => ({}));
          log("Emojis", `⚠ Erro no emoji ${emoji.name}: ${errData.message || res.status}`, pct(), "warning");
        }
      } catch {
        log("Emojis", `⚠ Falha ao baixar emoji: ${emoji.name}`, pct(), "warning");
      }
      currentStep++;
      await sleep(500);
    }
  }

  // ── 7. Clone stickers ─────────────────────────────────────────────────────
  if (options.cloneStickers && snapshot.stickers.length > 0) {
    for (const sticker of snapshot.stickers) {
      log("Stickers", `Copiando sticker: ${sticker.name}`, pct(), "info");
      try {
        const stickerUrl = `https://media.discordapp.net/stickers/${sticker.id}.png`;
        const stickerRes = await fetch(stickerUrl);
        if (!stickerRes.ok) { currentStep++; continue; }
        const blob = await stickerRes.blob();
        const formData = new FormData();
        formData.append("name", sticker.name);
        formData.append("description", sticker.description || sticker.name);
        formData.append("tags", sticker.tags || sticker.name.slice(0, 20));
        formData.append("file", blob, `${sticker.name}.png`);
        const res = await fetch(`${DISCORD_API}/guilds/${targetGuildId}/stickers`, {
          method: "POST",
          headers: { Authorization: token },
          body: formData,
        });
        if (res.ok) {
          log("Stickers", `✓ Sticker copiado: ${sticker.name}`, pct(), "success");
        } else {
          log("Stickers", `⚠ Erro no sticker ${sticker.name}`, pct(), "warning");
        }
      } catch {
        log("Stickers", `⚠ Falha ao copiar sticker: ${sticker.name}`, pct(), "warning");
      }
      currentStep++;
      await sleep(600);
    }
  }

  let templateLink: string | null = null;
  try {
    log("Template", "Gerando link de template do Discord...", pct(), "info");
    const templateCode = await getOrCreateTemplate(token, targetGuildId);
    if (templateCode) {
      templateLink = `https://discord.new/${templateCode}`;
      log("Template", `✓ Template gerado: ${templateLink}`, pct(), "success");
    } else {
      log("Template", "⚠ Não foi possível gerar o link do template", pct(), "warning");
    }
  } catch (err: any) {
    log("Template", `⚠ Erro ao gerar template: ${err.message}`, pct(), "warning");
  }

  log("Concluído", "✓ Clonagem finalizada com sucesso!", 100, "success");
  return templateLink;
}
