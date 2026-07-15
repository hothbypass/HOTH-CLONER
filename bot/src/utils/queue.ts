/**
 * Clone Queue — HOTH CLONER BOT
 *
 * Features:
 * - Priority queue: premium members (PREMIUM_ROLE_ID) skip to the front
 * - Real-time DM progress: single message edited at each step
 * - Cooldown: one active clone per user every CLONE_COOLDOWN_HOURS hours
 * - Per-item snapshot data stored for preview before confirmation
 */

import { Client, EmbedBuilder, Message, TextChannel, DMChannel } from 'discord.js';
import { logger } from './logger';
import { ENV } from '../config/env';
import { createCloneRequest, updateCloneStatus, addCloneLog } from './api';
import {
  logCloneStarted, logCloneSuccess, logCloneFailed,
  logInvalidToken, logUnauthorizedAccess, logRateLimit,
} from './adminLogger';

// ─── Types ────────────────────────────────────────────────────────────────────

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

export interface QueueItem {
  id: string;
  userId: string;
  username: string;
  sourceId: string;
  targetId: string;
  options: CloneOptions;
  priority: boolean;
  addedAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  error?: string;
  dbId?: number | null;
  snapshotSummary?: SnapshotSummary;
  userToken: string;
  /** Accumulated log lines shown in DM terminal embed */
  logs: string[];
  /** Stats collected during cloning */
  stats: {
    rolesCreated: number;
    rolesFailed: number;
    categoriesCreated: number;
    channelsCreated: number;
    channelsFailed: number;
    ticketsSkipped: number;
    emojisCloned: number;
    stickersCloned: number;
  };
}

export interface SnapshotSummary {
  guildName: string;
  guildIcon: string | null;
  rolesCount: number;
  channelsCount: number;
  emojisCount: number;
  stickersCount: number;
}

interface BackupData {
  guild: any;
  roles: any[];
  channels: any[];
  emojis: any[];
}

// ─── State ────────────────────────────────────────────────────────────────────

const queue: QueueItem[] = [];
let isProcessing = false;
let botClient: Client | null = null;

/** userId → timestamp of their last COMPLETED or FAILED clone */
const cooldownMap = new Map<string, Date>();

// ─── Public API ───────────────────────────────────────────────────────────────

export function initQueue(client: Client) {
  botClient = client;
  logger.info('Queue de clonagem inicializada');
}

/**
 * Send a rich embed to the configured CLONE_LOG_CHANNEL_ID after a successful clone.
 */
async function sendToLogChannel(
  item: QueueItem,
  backupData: BackupData,
  templateLink: string | null,
): Promise<void> {
  if (!botClient || !ENV.CLONE_LOG_CHANNEL_ID) return;

  try {
    const channel = await botClient.channels.fetch(ENV.CLONE_LOG_CHANNEL_ID);
    if (!channel || !channel.isTextBased()) return;
    const textChannel = channel as TextChannel;

    const guild = (backupData as any).guild;
    const guildName = guild?.name ?? item.sourceId;
    const iconUrl = guild?.icon
      ? `https://cdn.discordapp.com/icons/${item.sourceId}/${guild.icon}.png`
      : null;

    const durSec = item.startedAt && item.completedAt
      ? Math.round((item.completedAt.getTime() - item.startedAt.getTime()) / 1000)
      : null;

    const embed = new EmbedBuilder()
      .setTitle('Clone Concluido')
      .setColor(0x10B981)
      .setDescription(
        [
          `**Servidor:** ${guildName}`,
          `**Solicitante:** <@${item.userId}> (\`${item.username}\`)`,
          `**Origem:** \`${item.sourceId}\``,
          `**Destino:** \`${item.targetId}\``,
          durSec !== null ? `**Duracao:** ${durSec}s` : '',
        ]
          .filter(Boolean)
          .join('\n')
      )
      .addFields({
        name: 'Template Discord',
        value: templateLink
          ? `[Abrir template](${templateLink})\n\`${templateLink}\``
          : 'Nao foi possivel gerar o link de template.',
        inline: false,
      })
      .setFooter({ text: `HOTH CLONER — ID: ${item.id}` })
      .setTimestamp();

    if (iconUrl) embed.setThumbnail(iconUrl);

    await textChannel.send({ embeds: [embed] });
    logger.info(`[QUEUE] Log enviado no canal ${ENV.CLONE_LOG_CHANNEL_ID}`);
  } catch (err: any) {
    logger.warn(`[QUEUE] Falha ao enviar log no canal: ${err.message}`);
  }
}

/**
 * Check if a user is currently on cooldown.
 * Returns the Date when the cooldown expires, or null if they're free.
 */
export function getUserCooldown(userId: string): Date | null {
  const lastClone = cooldownMap.get(userId);
  if (!lastClone) return null;
  const cooldownMs = ENV.CLONE_COOLDOWN_HOURS * 60 * 60 * 1000;
  const expiresAt = new Date(lastClone.getTime() + cooldownMs);
  return expiresAt > new Date() ? expiresAt : null;
}

/**
 * Add a request to the queue.
 * Premium members (priority=true) are inserted before all non-priority pending items.
 */
export function addToQueue(item: Omit<QueueItem, 'addedAt' | 'status' | 'logs' | 'stats'>): QueueItem {
  const queueItem: QueueItem = {
    ...item,
    addedAt: new Date(),
    status: 'pending',
    logs: [],
    stats: {
      rolesCreated: 0, rolesFailed: 0,
      categoriesCreated: 0,
      channelsCreated: 0, channelsFailed: 0,
      ticketsSkipped: 0,
      emojisCloned: 0, stickersCloned: 0,
    },
  };

  if (item.priority) {
    // Insert before the first non-priority pending item
    const insertIdx = queue.findIndex(q => q.status === 'pending' && !q.priority);
    if (insertIdx === -1) {
      queue.push(queueItem);
    } else {
      queue.splice(insertIdx, 0, queueItem);
    }
    logger.info(`[QUEUE] Pedido PREMIUM ${item.id} de ${item.username} inserido na fila prioritaria.`);
  } else {
    queue.push(queueItem);
    logger.info(`[QUEUE] Pedido ${item.id} de ${item.username} adicionado. Total na fila: ${queue.length}`);
  }

  if (!isProcessing) {
    processQueue();
  }

  return queueItem;
}

export function getQueueStatus() {
  const pending = queue.filter(q => q.status === 'pending');
  return {
    total: queue.length,
    pending: pending.length,
    processing: queue.filter(q => q.status === 'processing').length,
    completed: queue.filter(q => q.status === 'completed').length,
    failed: queue.filter(q => q.status === 'failed').length,
    items: queue.slice(-20),
  };
}

export function getUserRequests(userId: string): QueueItem[] {
  return queue.filter(q => q.userId === userId);
}

/** Find a specific request by ID (for /clone-status) */
export function getRequestById(id: string): QueueItem | undefined {
  return queue.find(q => q.id === id);
}

/**
 * Fetch a quick snapshot summary from the source guild to use in the preview embed.
 * Does NOT apply anything — read-only.
 */
export async function fetchSnapshotSummary(sourceId: string, userToken: string): Promise<SnapshotSummary> {
  const DISCORD_API = 'https://discord.com/api/v10';
  if (!userToken) throw new Error('Token do Discord é obrigatório.');

  // Log de diagnóstico do token (sem expor o valor completo)
  const tokenLen = userToken.length;
  const tokenPreview = `${userToken.slice(0, 10)}...${userToken.slice(-6)}`;
  logger.info(`[PREVIEW] Token recebido — ${tokenLen} chars — preview: ${tokenPreview}`);

  const headers = { 'Authorization': userToken, 'Content-Type': 'application/json' };

  // Primeiro valida o token fazendo /users/@me
  const meRes = await fetch(`${DISCORD_API}/users/@me`, { headers });
  logger.info(`[PREVIEW] /users/@me status: ${meRes.status}`);
  if (!meRes.ok) {
    const body = await meRes.text().catch(() => '');
    const status = meRes.status;
    logger.error(`[PREVIEW] Token rejeitado — status ${status} — body: ${body.slice(0, 200)}`);
    if (status === 401) {
      logInvalidToken({ userId: '', username: '', sourceId, tokenPreview: tokenPreview });
      throw new Error('Token invalido ou expirado (401). Gere um novo token e tente novamente.');
    }
    throw new Error(`Token rejeitado pela API do Discord (${status}).`);
  }
  const me = (await meRes.json()) as any;
  logger.info(`[PREVIEW] Token valido — conta: ${me.username}#${me.discriminator || '0'} (ID: ${me.id})`);

  // Busca o servidor
  const guildRes = await fetch(`${DISCORD_API}/guilds/${sourceId}`, { headers });
  logger.info(`[PREVIEW] /guilds/${sourceId} status: ${guildRes.status}`);

  if (!guildRes.ok) {
    const status = guildRes.status;
    if (status === 401) {
      throw new Error('Token invalido ou expirado (401). Gere um novo token e tente novamente.');
    }
    if (status === 403) {
      logUnauthorizedAccess({ userId: me.id, username: me.username, accountName: me.username, sourceId });
      throw new Error(
        `Sem permissao para acessar este servidor (403).\n` +
        `A conta **${me.username}** nao e membro do servidor \`${sourceId}\`.\n` +
        `Use o token de uma conta que ja esta dentro do servidor de origem.`
      );
    }
    if (status === 404) {
      throw new Error(
        `Servidor nao encontrado (404).\n` +
        `Verifique se o ID \`${sourceId}\` esta correto.\n` +
        `Dica: clique com botao direito no servidor → Copiar ID (ative Modo Dev em Configuracoes → Avancado).`
      );
    }
    throw new Error(`Erro ao acessar servidor de origem (${status}).`);
  }

  const guild = (await guildRes.json()) as any;
  logger.info(`[PREVIEW] Servidor encontrado: ${guild.name} (${sourceId})`);

  // Busca o restante em paralelo
  const [rolesRes, channelsRes, emojisRes, stickersRes] = await Promise.all([
    fetch(`${DISCORD_API}/guilds/${sourceId}/roles`, { headers }),
    fetch(`${DISCORD_API}/guilds/${sourceId}/channels`, { headers }),
    fetch(`${DISCORD_API}/guilds/${sourceId}/emojis`, { headers }),
    fetch(`${DISCORD_API}/guilds/${sourceId}/stickers`, { headers }),
  ]);

  const roles = rolesRes.ok ? ((await rolesRes.json()) as any[]) : [];
  const channels = channelsRes.ok ? ((await channelsRes.json()) as any[]) : [];
  const emojis = emojisRes.ok ? ((await emojisRes.json()) as any[]) : [];
  const stickers = stickersRes.ok ? ((await stickersRes.json()) as any[]) : [];

  return {
    guildName: guild.name,
    guildIcon: guild.icon
      ? `https://cdn.discordapp.com/icons/${sourceId}/${guild.icon}.png`
      : null,
    rolesCount: Array.isArray(roles) ? roles.filter((r: any) => r.name !== '@everyone').length : 0,
    channelsCount: Array.isArray(channels) ? channels.length : 0,
    emojisCount: Array.isArray(emojis) ? emojis.length : 0,
    stickersCount: Array.isArray(stickers) ? stickers.length : 0,
  };
}

// ─── Queue Processing ─────────────────────────────────────────────────────────

async function processQueue() {
  isProcessing = true;

  while (queue.some(q => q.status === 'pending')) {
    const item = queue.find(q => q.status === 'pending');
    if (!item) break;

    item.status = 'processing';
    item.startedAt = new Date();
    logger.info(`[QUEUE] Processando pedido ${item.id} de ${item.username}...`);

    // Admin log
    logCloneStarted({
      requestId: item.id,
      userId: item.userId,
      username: item.username,
      sourceId: item.sourceId,
      targetId: item.targetId,
      priority: item.priority,
      queuePosition: queue.filter(q => q.status === 'pending').length + 1,
    });

    // Persist to DB (fire-and-forget — bot works even if backend is down)
    const { dbId } = await createCloneRequest({
      discordId: item.userId,        // Discord snowflake — server resolves to numeric DB id
      sourceGuildId: item.sourceId,
      targetGuildId: item.targetId,
      sourceToken: item.userToken,
      targetToken: item.userToken,
      options: item.options,
      requestedBy: item.username,
    });
    item.dbId = dbId;
    if (dbId) {
      await updateCloneStatus(dbId, 'processing', 0);
    }

    // Send initial DM — two embeds: progress + terminal log
    addLog(item, `Iniciando clonagem de ${item.sourceId} → ${item.targetId}`, 'info');
    const dmMessage = await sendDMMessage(item.userId, buildProgressEmbeds(item, 'Iniciando...', 0));

    try {
      const backupData = await performClone(item, dmMessage);

      let templateLink: string | null = null;
      try {
        await updateProgress(dmMessage, item, 'Gerando link do template...', 98);
        const templateCode = await getOrCreateTemplate(item.userToken, item.targetId);
        if (templateCode) {
          templateLink = `https://discord.new/${templateCode}`;
        }
      } catch (err) {
        logger.warn(`[QUEUE] Falha ao gerar template para ${item.targetId}`);
      }

      item.status = 'completed';
      item.completedAt = new Date();
      logger.success(`[QUEUE] Pedido ${item.id} concluido com sucesso.`);

      if (item.dbId) {
        await updateCloneStatus(item.dbId, 'completed', 100);
        await addCloneLog(item.dbId, 'success', `Clonagem concluida em ${Math.round((Date.now() - item.startedAt!.getTime()) / 1000)}s`, 'completed');
        if (templateLink) {
          await addCloneLog(item.dbId, 'success', `Template gerado: ${templateLink}`, 'completed');
        }
      }

      addLog(item, `✓ Clonagem concluida em ${Math.round((Date.now() - item.startedAt!.getTime()) / 1000)}s`, 'ok');
      cooldownMap.set(item.userId, new Date());
      await sendToLogChannel(item, backupData, templateLink);

      // Admin log
      logCloneSuccess({
        requestId: item.id,
        userId: item.userId,
        username: item.username,
        guildName: backupData.guild?.name ?? item.sourceId,
        sourceId: item.sourceId,
        targetId: item.targetId,
        durationSec: Math.round((Date.now() - item.startedAt!.getTime()) / 1000),
        rolesCreated: item.stats.rolesCreated,
        channelsCreated: item.stats.channelsCreated,
        emojisCloned: item.stats.emojisCloned,
        ticketsSkipped: item.stats.ticketsSkipped,
        templateLink,
      });

      await editOrSendDM(dmMessage, item.userId, [
        createSuccessEmbed(item, backupData, templateLink),
        createSuccessLogEmbed(item),
      ]);

    } catch (err: any) {
      item.status = 'failed';
      item.completedAt = new Date();
      item.error = err.message;
      logger.error(`[QUEUE] Pedido ${item.id} falhou: ${err.message}`);

      // Persist failure to DB
      if (item.dbId) {
        await updateCloneStatus(item.dbId, 'failed', undefined, err.message.substring(0, 500));
        await addCloneLog(item.dbId, 'error', err.message.substring(0, 500), 'failed');
      }

      // Set cooldown even on failure to prevent spam
      cooldownMap.set(item.userId, new Date());
      addLog(item, `✗ Falha: ${err.message.substring(0, 120)}`, 'err');

      // Admin log
      logCloneFailed({
        requestId: item.id,
        userId: item.userId,
        username: item.username,
        sourceId: item.sourceId,
        targetId: item.targetId,
        durationSec: Math.round((Date.now() - item.startedAt!.getTime()) / 1000),
        error: err.message,
        rolesCreated: item.stats.rolesCreated,
        channelsCreated: item.stats.channelsCreated,
      });

      await editOrSendDM(dmMessage, item.userId, [
        createFailureEmbed(item, err.message),
        createFailureLogEmbed(item),
      ]);
    }

    await sleep(2000);
  }

  isProcessing = false;
  logger.info('[QUEUE] Fila processada. Aguardando novos pedidos...');
}

// ─── Clone Logic ──────────────────────────────────────────────────────────────

async function performClone(item: QueueItem, dmMessage: Message | null): Promise<BackupData> {
  const DISCORD_API = 'https://discord.com/api/v10';
  const userToken = item.userToken;
  if (!userToken) throw new Error('Token do Discord não fornecido no pedido.');

  const headers = { 'Authorization': userToken, 'Content-Type': 'application/json' };

  const backupData: BackupData = { guild: null, roles: [], channels: [], emojis: [] };

  // ── Step 1: Fetch source guild ──
  await updateProgressForce(dmMessage, item, 'Coletando informacoes do servidor de origem...', 5);
  const guildRes = await fetch(`${DISCORD_API}/guilds/${item.sourceId}?with_counts=true`, { headers });
  if (!guildRes.ok) throw new Error(`Falha ao acessar o servidor de origem: ${guildRes.status} ${guildRes.statusText}`);
  backupData.guild = (await guildRes.json()) as any;
  logger.info(`[QUEUE][${item.id}] Servidor de origem: ${backupData.guild.name}`);

  // ── Step 2: Fetch roles ──
  await updateProgressForce(dmMessage, item, 'Coletando cargos...', 12);
  const rolesRes = await fetch(`${DISCORD_API}/guilds/${item.sourceId}/roles`, { headers });
  if (rolesRes.ok) backupData.roles = (await rolesRes.json()) as any[];
  logger.info(`[QUEUE][${item.id}] Cargos coletados: ${backupData.roles.length}`);

  // ── Step 3: Fetch channels ──
  await updateProgressForce(dmMessage, item, 'Coletando canais e categorias...', 20);
  const channelsRes = await fetch(`${DISCORD_API}/guilds/${item.sourceId}/channels`, { headers });
  if (channelsRes.ok) backupData.channels = (await channelsRes.json()) as any[];
  logger.info(`[QUEUE][${item.id}] Canais coletados: ${backupData.channels.length}`);

  // ── Step 4: Fetch emojis ──
  await updateProgressForce(dmMessage, item, 'Coletando emojis...', 28);
  const emojisRes = await fetch(`${DISCORD_API}/guilds/${item.sourceId}/emojis`, { headers });
  if (emojisRes.ok) backupData.emojis = (await emojisRes.json()) as any[];
  logger.info(`[QUEUE][${item.id}] Emojis coletados: ${backupData.emojis.length}`);

  // ── Step 5: Apply to target ──
  await updateProgressForce(dmMessage, item, 'Iniciando aplicacao no servidor de destino...', 35);
  if (item.targetId && item.options) {
    await applyToTarget(item, backupData, headers, dmMessage);
  }

  await updateProgressForce(dmMessage, item, 'Finalizando clonagem...', 97);
  return backupData;
}

// ── Rate-limit aware fetch wrapper ──────────────────────────────────────────
async function discordRequest(
  url: string,
  options: RequestInit,
  retries = 3,
): Promise<Response> {
  let res = await fetch(url, options);
  for (let i = 0; i < retries && res.status === 429; i++) {
    let wait = 1000;
    try {
      const body = await res.clone().json() as any;
      wait = Math.ceil((body.retry_after ?? 1) * 1000) + 200;
    } catch {/* ignore */}
    logger.warn(`[RATE-LIMIT] 429 em ${url} — aguardando ${wait}ms`);
    await sleep(wait);
    res = await fetch(url, options);
  }
  return res;
}
function isTicketChannel(ch: any): boolean {
  if (!ch.name) return false;
  const name = ch.name.toLowerCase();
  // Common ticket channel patterns
  const ticketPatterns = [
    /^ticket-/,
    /^ticket_/,
    /^ticket\d/,
    /🎫/,
    /^suporte-/,
    /^support-/,
    /^atendimento-/,
    /^chamado-/,
    /^pedido-/,
  ];
  return ticketPatterns.some(p => p.test(name));
}

// ── Apply to target ──────────────────────────────────────────────────────────
async function applyToTarget(
  item: QueueItem,
  backupData: BackupData,
  headers: Record<string, string>,
  dmMessage: Message | null,
) {
  const DISCORD_API = 'https://discord.com/api/v10';
  const { options, targetId } = item;

  // ── Calc total steps for accurate % ──────────────────────────────
  const rolesCount   = options.cloneRoles ? (backupData.roles || []).filter((r: any) => r.name !== '@everyone').length : 0;
  const nonTicketChs = options.cloneChannels
    ? (backupData.channels || []).filter((ch: any) => !isTicketChannel(ch))
    : [];
  const channelCount = nonTicketChs.length;
  const totalSteps   = 4 + rolesCount + channelCount; // delete roles + delete channels + clone roles + clone channels + name/icon + template
  let step = 0;
  const pct = () => 35 + Math.round((step / Math.max(totalSteps, 1)) * 60); // 35% → 95%

  // ── 1. Name & icon ────────────────────────────────────────────────
  const guildPatch: Record<string, unknown> = {};
  if (options.cloneName && backupData.guild?.name) guildPatch.name = backupData.guild.name;

  if (options.cloneIcon && backupData.guild?.icon) {
    await updateProgressForce(dmMessage, item, 'Baixando icone do servidor...', pct());
    try {
      const iconHash: string = backupData.guild.icon;
      const ext = iconHash.startsWith('a_') ? 'gif' : 'png';
      const iconUrl = `https://cdn.discordapp.com/icons/${backupData.guild.id}/${iconHash}.${ext}?size=1024`;
      const iconRes = await fetch(iconUrl);
      if (iconRes.ok) {
        const arrayBuffer = await iconRes.arrayBuffer();
        const base64 = Buffer.from(arrayBuffer).toString('base64');
        guildPatch.icon = `data:image/${ext === 'gif' ? 'gif' : 'png'};base64,${base64}`;
      }
    } catch {/* ignore */}
  }

  if (Object.keys(guildPatch).length > 0) {
    await updateProgressForce(dmMessage, item, 'Aplicando nome e icone...', pct());
    const patchRes = await fetch(`${DISCORD_API}/guilds/${targetId}`, {
      method: 'PATCH', headers, body: JSON.stringify(guildPatch),
    });
    if (!patchRes.ok) logger.warn(`[QUEUE][${item.id}] PATCH guild falhou: ${patchRes.status}`);
    await sleep(500);
  }
  step++;

  // ── 2. Delete existing roles ──────────────────────────────────────
  if (options.deleteExistingRoles) {
    const existingRolesRes = await fetch(`${DISCORD_API}/guilds/${targetId}/roles`, { headers });
    if (existingRolesRes.ok) {
      const existingRoles = (await existingRolesRes.json()) as any[];
      const deletable = existingRoles.filter((r: any) => r.name !== '@everyone' && !r.managed);
      await updateProgressForce(dmMessage, item, `Removendo ${deletable.length} cargos existentes...`, pct());
      for (const role of deletable) {
        try {
          await fetch(`${DISCORD_API}/guilds/${targetId}/roles/${role.id}`, { method: 'DELETE', headers });
          await sleep(100);
        } catch {/* ignore */}
      }
    }
    logger.info(`[QUEUE][${item.id}] Cargos existentes removidos.`);
  }
  step++;

  // ── 3. Delete existing channels ───────────────────────────────────
  if (options.deleteExistingChannels) {
    const existingRes = await fetch(`${DISCORD_API}/guilds/${targetId}/channels`, { headers });
    if (existingRes.ok) {
      const existing = (await existingRes.json()) as any[];
      await updateProgressForce(dmMessage, item, `Removendo ${existing.length} canais existentes...`, pct());
      for (const ch of existing) {
        try {
          await fetch(`${DISCORD_API}/channels/${ch.id}`, { method: 'DELETE', headers });
          await sleep(100);
        } catch {/* ignore */}
      }
    }
    logger.info(`[QUEUE][${item.id}] Canais existentes removidos.`);
  }
  step++;

  // ── 4. Clone roles ────────────────────────────────────────────────
  const roleIdMap: Record<string, string> = {};
  if (options.cloneRoles) {
    const sortedRoles = (backupData.roles || [])
      .filter((r: any) => r.name !== '@everyone')
      .sort((a: any, b: any) => a.position - b.position);

    await updateProgressForce(dmMessage, item, `Criando ${sortedRoles.length} cargos...`, pct());
    let doneRoles = 0;
    for (const role of sortedRoles) {
      doneRoles++;
      step++;
      try {
        const res = await discordRequest(`${DISCORD_API}/guilds/${targetId}/roles`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: role.name,
            color: role.color,
            hoist: role.hoist,
            mentionable: role.mentionable,
            permissions: role.permissions,
          }),
        });
        if (res.ok) {
          const newRole = (await res.json()) as any;
          roleIdMap[role.id] = newRole.id;
          item.stats.rolesCreated++;
        } else {
          item.stats.rolesFailed++;
          addLog(item, `⚠ Cargo falhou: ${role.name} (${res.status})`, 'warn');
        }
        await sleep(200);
      } catch (e: any) {
        item.stats.rolesFailed++;
      }
      if (doneRoles % 8 === 0) {
        await updateProgress(dmMessage, item, `Cargos: ${doneRoles}/${sortedRoles.length}`, pct());
      }
    }
    addLog(item, `✓ ${item.stats.rolesCreated} cargos criados${item.stats.rolesFailed > 0 ? `, ${item.stats.rolesFailed} falharam` : ''}`, 'ok');
    await updateProgressForce(dmMessage, item, `${item.stats.rolesCreated}/${sortedRoles.length} cargos criados`, pct());
  }

  // ── 5. Clone channels (skip tickets) ─────────────────────────────
  if (options.cloneChannels) {
    const categoryMap: Record<string, string> = {};
    const channelIdMap: Record<string, string> = {};

    const buildOverwrites = (overwrites?: any[]) => {
      if (!options.clonePermissions || !overwrites) return [];
      return overwrites.map((ow: any) => {
        let mappedId = ow.id;
        if (ow.type === 0) {
          mappedId = ow.id === backupData.guild?.id ? targetId : roleIdMap[ow.id];
        }
        if (!mappedId) return null;
        return { id: mappedId, type: ow.type, allow: ow.allow, deny: ow.deny };
      }).filter(Boolean);
    };

    const sortedChannels = nonTicketChs.sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0));
    const ticketSkipped  = (backupData.channels || []).length - sortedChannels.length;
    if (ticketSkipped > 0) logger.info(`[QUEUE][${item.id}] ${ticketSkipped} canais de ticket ignorados.`);

    const categories    = sortedChannels.filter((c: any) => c.type === 4);
    const nonCategories = sortedChannels.filter((c: any) => c.type !== 4);

    await updateProgressForce(dmMessage, item, `Criando ${categories.length} categorias...`, pct());
    for (const ch of categories) {
      step++;
      try {
        const res = await discordRequest(`${DISCORD_API}/guilds/${targetId}/channels`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: ch.name, type: 4, position: ch.position,
            permission_overwrites: buildOverwrites(ch.permission_overwrites),
          }),
        });
        if (res.ok) {
          const newCh = (await res.json()) as any;
          categoryMap[ch.id] = newCh.id;
          channelIdMap[ch.id] = newCh.id;
          item.stats.categoriesCreated++;
        }
        await sleep(200);
      } catch {/* ignore */}
    }
    addLog(item, `✓ ${item.stats.categoriesCreated}/${categories.length} categorias criadas`, 'ok');

    await updateProgressForce(dmMessage, item, `Criando ${nonCategories.length} canais...`, pct());
    let doneCh = 0;
    for (const ch of nonCategories) {
      doneCh++;
      step++;
      try {
        const body: any = {
          name: ch.name, type: ch.type, position: ch.position,
          permission_overwrites: buildOverwrites(ch.permission_overwrites),
        };
        if (ch.parent_id && categoryMap[ch.parent_id]) body.parent_id = categoryMap[ch.parent_id];
        if (ch.topic)                 body.topic = ch.topic;
        if (ch.nsfw !== undefined)    body.nsfw = ch.nsfw;
        if (ch.rate_limit_per_user)   body.rate_limit_per_user = ch.rate_limit_per_user;
        if (ch.bitrate)               body.bitrate = ch.bitrate;
        if (ch.user_limit !== undefined) body.user_limit = ch.user_limit;
        if (ch.default_auto_archive_duration) body.default_auto_archive_duration = ch.default_auto_archive_duration;

        let res = await discordRequest(`${DISCORD_API}/guilds/${targetId}/channels`, {
          method: 'POST', headers, body: JSON.stringify(body),
        });

        // Fallback announcement → text
        if (!res.ok && ch.type === 5) {
          body.type = 0;
          res = await discordRequest(`${DISCORD_API}/guilds/${targetId}/channels`, {
            method: 'POST', headers, body: JSON.stringify(body),
          });
        }

        if (res.ok) {
          const newCh = (await res.json()) as any;
          channelIdMap[ch.id] = newCh.id;
          item.stats.channelsCreated++;
        } else {
          item.stats.channelsFailed++;
          addLog(item, `⚠ Canal falhou: ${ch.name} (${res.status})`, 'warn');
        }
        await sleep(200);
      } catch {
        item.stats.channelsFailed++;
      }

      if (doneCh % 10 === 0) {
        await updateProgress(dmMessage, item, `Canais: ${doneCh}/${nonCategories.length}`, pct());
      }
    }
    item.stats.ticketsSkipped = ticketSkipped;
    addLog(item, `✓ ${item.stats.channelsCreated}/${nonCategories.length} canais criados${ticketSkipped > 0 ? ` (${ticketSkipped} tickets ignorados)` : ''}${item.stats.channelsFailed > 0 ? ` — ${item.stats.channelsFailed} falharam` : ''}`, 'ok');
    await updateProgressForce(dmMessage, item, `${item.stats.channelsCreated} canais criados`, pct());
  }
}

// ─── DM Helpers ───────────────────────────────────────────────────────────────

async function sendDMMessage(userId: string, embeds: EmbedBuilder[]): Promise<Message | null> {
  if (!botClient) return null;
  try {
    const user = await botClient.users.fetch(userId);
    const dmChannel = await user.createDM();
    return await dmChannel.send({ embeds });
  } catch (err: any) {
    logger.warn(`[DM] Não foi possível enviar DM para ${userId}: ${err.message}`);
    return null;
  }
}

async function editOrSendDM(msg: Message | null, userId: string, embeds: EmbedBuilder[]): Promise<void> {
  if (msg) {
    try {
      await msg.edit({ embeds });
      return;
    } catch {/* fall through */}
  }
  await sendDMMessage(userId, embeds);
}

const lastDmEdit = new Map<string, number>();

/**
 * Add a log line to the item and update the DM (throttled).
 */
function addLog(item: QueueItem, line: string, type: 'info' | 'ok' | 'warn' | 'err' = 'info'): void {
  const prefix = { info: '›', ok: '✓', warn: '⚠', err: '✗' }[type];
  item.logs.push(`${prefix} ${line}`);
  // Keep last 20 lines to avoid embed overflow
  if (item.logs.length > 20) item.logs.shift();
}

async function updateProgress(
  msg: Message | null,
  item: QueueItem,
  stepLabel: string,
  percent: number,
): Promise<void> {
  if (msg) {
    const now = Date.now();
    const lastEdit = lastDmEdit.get(item.id) ?? 0;
    if (now - lastEdit >= 3000) {
      try {
        await msg.edit({ embeds: buildProgressEmbeds(item, stepLabel, percent) });
        lastDmEdit.set(item.id, now);
      } catch {/* ignore */}
    }
  }
  if (item.dbId) {
    updateCloneStatus(item.dbId, 'processing', percent).catch(() => {});
  }
}

async function updateProgressForce(
  msg: Message | null,
  item: QueueItem,
  stepLabel: string,
  percent: number,
): Promise<void> {
  if (msg) {
    try {
      await msg.edit({ embeds: buildProgressEmbeds(item, stepLabel, percent) });
      lastDmEdit.set(item.id, Date.now());
    } catch {/* ignore */}
  }
  if (item.dbId) {
    updateCloneStatus(item.dbId, 'processing', percent).catch(() => {});
    addCloneLog(item.dbId, 'info', stepLabel, `${percent}%`).catch(() => {});
  }
}

// ─── Embeds ───────────────────────────────────────────────────────────────────

function buildProgressBar(percent: number): string {
  const filled = Math.round(percent / 10);
  const empty = 10 - filled;
  return `${'█'.repeat(filled)}${'░'.repeat(empty)} **${percent}%**`;
}

/**
 * Returns [progressEmbed, terminalEmbed] — two embeds shown in the DM.
 */
function buildProgressEmbeds(item: QueueItem, stepLabel: string, percent: number): EmbedBuilder[] {
  const elapsed = item.startedAt
    ? Math.round((Date.now() - item.startedAt.getTime()) / 1000)
    : 0;

  const progressEmbed = new EmbedBuilder()
    .setTitle('HOTH CLONER — Clonagem em Andamento')
    .setDescription(
      [
        `**ID:** \`${item.id}\`  |  **Origem:** \`${item.sourceId}\`  →  \`${item.targetId}\``,
        '',
        `**Etapa atual:** ${stepLabel}`,
        '',
        buildProgressBar(percent),
        '',
        `⏱ Tempo decorrido: **${elapsed}s**`,
      ].join('\n')
    )
    .setColor(0xF59E0B)
    .setFooter({ text: `HOTH CLONER${item.priority ? ' — Premium' : ''}` })
    .setTimestamp();

  const logLines = item.logs.slice(-12); // last 12 lines
  const terminalEmbed = new EmbedBuilder()
    .setTitle('📋 Log em Tempo Real')
    .setDescription(
      logLines.length > 0
        ? '```\n' + logLines.join('\n') + '\n```'
        : '```\nAguardando logs...\n```'
    )
    .setColor(0x1e1f22);

  return [progressEmbed, terminalEmbed];
}

export function createPreviewEmbed(item: Pick<QueueItem, 'id' | 'sourceId' | 'targetId' | 'options' | 'priority'>, summary: SnapshotSummary): EmbedBuilder {
  const { options } = item;
  const cloneItems: string[] = [];
  if (options.cloneRoles)    cloneItems.push(`Cargos — ${summary.rolesCount} encontrados`);
  if (options.cloneChannels) cloneItems.push(`Canais — ${summary.channelsCount} encontrados`);
  if (options.cloneEmojis)   cloneItems.push(`Emojis — ${summary.emojisCount} encontrados`);
  if (options.cloneStickers) cloneItems.push(`Stickers — ${summary.stickersCount} encontrados`);
  if (options.cloneName)     cloneItems.push('Nome do servidor');
  if (options.cloneIcon)     cloneItems.push('Icone do servidor');
  const warnings: string[] = [];
  if (options.deleteExistingRoles)    warnings.push('Cargos atuais do destino serao removidos.');
  if (options.deleteExistingChannels) warnings.push('Canais atuais do destino serao removidos.');
  return new EmbedBuilder()
    .setTitle('HOTH CLONER — Previa da Clonagem')
    .setDescription(
      [
        `**Servidor de Origem:** ${summary.guildName} (\`${item.sourceId}\`)`,
        `**Servidor de Destino:** \`${item.targetId}\``,
        '',
        '**Itens que serao clonados:**',
        ...cloneItems.map(l => `> ${l}`),
        '',
        ...(warnings.length > 0 ? ['**Atencao:**', ...warnings.map(w => `> ${w}`), ''] : []),
        `**ID do Pedido:** \`${item.id}\``,
        '',
        '_Confirme para adicionar a fila de clonagem._',
      ].join('\n')
    )
    .setThumbnail(summary.guildIcon)
    .setColor(0x5865F2)
    .setFooter({ text: `HOTH CLONER${item.priority ? ' — Fila Premium' : ''}` })
    .setTimestamp();
}

function createSuccessEmbed(item: QueueItem, backupData: BackupData, templateLink: string | null): EmbedBuilder {
  const guildName = backupData.guild?.name || 'Servidor';
  const duration  = item.startedAt ? Math.round((Date.now() - item.startedAt.getTime()) / 1000) : 0;
  const s = item.stats;

  const lines = [
    `**Servidor:** ${guildName}`,
    `**ID do Pedido:** \`${item.id}\``,
    `**Tempo total:** ${duration}s`,
    '',
    '**Resumo:**',
    `> ✅ Cargos criados: **${s.rolesCreated}**${s.rolesFailed > 0 ? `  ⚠ falhas: ${s.rolesFailed}` : ''}`,
    `> ✅ Categorias: **${s.categoriesCreated}**`,
    `> ✅ Canais criados: **${s.channelsCreated}**${s.channelsFailed > 0 ? `  ⚠ falhas: ${s.channelsFailed}` : ''}`,
    s.ticketsSkipped > 0 ? `> 🎫 Tickets ignorados: **${s.ticketsSkipped}**` : '',
    s.emojisCloned > 0   ? `> 😀 Emojis clonados: **${s.emojisCloned}**` : '',
    s.stickersCloned > 0 ? `> 🖼 Stickers clonados: **${s.stickersCloned}**` : '',
  ].filter(l => l !== '');

  if (templateLink) {
    lines.push('', '**Template Discord:**', `> ${templateLink}`);
  }

  lines.push('', `Use \`/clone-status ${item.id}\` para detalhes completos.`);

  return new EmbedBuilder()
    .setTitle('✅ HOTH CLONER — Clonagem Concluida')
    .setDescription(lines.join('\n'))
    .setColor(0x10B981)
    .setThumbnail(
      backupData.guild?.icon
        ? `https://cdn.discordapp.com/icons/${item.sourceId}/${backupData.guild.icon}.png`
        : null
    )
    .setFooter({ text: `HOTH CLONER${item.priority ? ' — Premium' : ''}` })
    .setTimestamp();
}

function createSuccessLogEmbed(item: QueueItem): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle('📋 Log da Clonagem')
    .setDescription('```\n' + item.logs.slice(-18).join('\n') + '\n```')
    .setColor(0x10B981);
}

function createFailureEmbed(item: QueueItem, error: string): EmbedBuilder {
  const s = item.stats;
  const duration = item.startedAt ? Math.round((Date.now() - item.startedAt.getTime()) / 1000) : 0;

  const lines = [
    `**ID do Pedido:** \`${item.id}\``,
    `**Servidor Origem:** \`${item.sourceId}\``,
    `**Tempo ate falha:** ${duration}s`,
    '',
    '**O que foi feito antes da falha:**',
    s.rolesCreated > 0    ? `> ✅ Cargos criados: **${s.rolesCreated}**` : '',
    s.categoriesCreated > 0 ? `> ✅ Categorias: **${s.categoriesCreated}**` : '',
    s.channelsCreated > 0 ? `> ✅ Canais criados: **${s.channelsCreated}**` : '',
    '',
    '**Motivo da falha:**',
    `\`\`\`${error.substring(0, 400)}\`\`\``,
    '',
    'Verifique se o token tem permissao de administrador no servidor de destino.',
    `Use \`/clone-status ${item.id}\` para mais detalhes.`,
  ].filter(l => l !== '');

  return new EmbedBuilder()
    .setTitle('❌ HOTH CLONER — Falha na Clonagem')
    .setDescription(lines.join('\n'))
    .setColor(0xEF4444)
    .setFooter({ text: 'HOTH CLONER' })
    .setTimestamp();
}

function createFailureLogEmbed(item: QueueItem): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle('📋 Log da Clonagem (Falha)')
    .setDescription('```\n' + item.logs.slice(-18).join('\n') + '\n```')
    .setColor(0xEF4444);
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function getOrCreateTemplate(token: string, guildId: string): Promise<string | null> {
  const DISCORD_API = 'https://discord.com/api/v10';
  try {
    const res = await fetch(`${DISCORD_API}/guilds/${guildId}/templates`, {
      method: 'POST',
      headers: {
        Authorization: token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Hoth Cloner Template',
        description: 'Template gerado automaticamente pelo HOTH CLONER',
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as any;
      return data.code;
    }
    const getRes = await fetch(`${DISCORD_API}/guilds/${guildId}/templates`, {
      headers: {
        Authorization: token,
        'Content-Type': 'application/json',
      },
    });
    if (getRes.ok) {
      const data = (await getRes.json()) as any;
      if (Array.isArray(data) && data.length > 0) {
        const syncRes = await fetch(`${DISCORD_API}/guilds/${guildId}/templates/${data[0].code}`, {
          method: 'PUT',
          headers: {
            Authorization: token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: 'Hoth Cloner Template',
            description: 'Template gerado automaticamente pelo HOTH CLONER',
          }),
        });
        if (syncRes.ok) {
          const syncData = (await syncRes.json()) as any;
          return syncData.code;
        }
        return data[0].code;
      }
    }
  } catch (e) {
    logger.error(`Erro ao gerar template para guilda ${guildId}: ${e}`);
  }
  return null;
}
