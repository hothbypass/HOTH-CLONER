/**
 * Admin Logger — HOTH CLONER BOT
 *
 * Envia logs categorizados para o canal privado de ADM configurado em
 * ADMIN_LOG_CHANNEL_ID. Cada categoria tem cor e ícone distintos.
 *
 * Categorias:
 *  SISTEMA   — bot online/offline, restarts, erros fatais
 *  CLONE     — início, sucesso, falha de cada pedido
 *  SEGURANÇA — token inválido, tentativas suspeitas, rate limits
 *  FILA      — mudanças na fila, pedidos removidos/cancelados
 */

import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { ENV } from '../config/env';

// ─── Types ────────────────────────────────────────────────────────────────────

export type AdminLogCategory = 'SISTEMA' | 'CLONE' | 'SEGURANÇA' | 'FILA' | 'ERRO';

interface AdminLogOptions {
  category: AdminLogCategory;
  title: string;
  fields?: { name: string; value: string; inline?: boolean }[];
  description?: string;
  color?: number;
  userId?: string;
  username?: string;
}

// ─── Category config ──────────────────────────────────────────────────────────

const CATEGORY_CONFIG: Record<AdminLogCategory, { color: number; emoji: string }> = {
  SISTEMA:   { color: 0x5865F2, emoji: '🖥️' },
  CLONE:     { color: 0x10B981, emoji: '⚡' },
  'SEGURANÇA': { color: 0xEF4444, emoji: '🔐' },
  FILA:      { color: 0xF59E0B, emoji: '📋' },
  ERRO:      { color: 0xFF0000, emoji: '💥' },
};

// ─── State ────────────────────────────────────────────────────────────────────

let _client: Client | null = null;

// Track suspicious activity per user: userId → { count, firstSeen }
const suspiciousTracker = new Map<string, { count: number; firstSeen: number }>();

// ─── Init ─────────────────────────────────────────────────────────────────────

export function initAdminLogger(client: Client): void {
  _client = client;
}

// ─── Core send ────────────────────────────────────────────────────────────────

export async function sendAdminLog(opts: AdminLogOptions): Promise<void> {
  if (!_client || !ENV.ADMIN_LOG_CHANNEL_ID) return;

  try {
    const channel = await _client.channels.fetch(ENV.ADMIN_LOG_CHANNEL_ID);
    if (!channel?.isTextBased()) return;

    const cfg = CATEGORY_CONFIG[opts.category];
    const now = new Date();

    const embed = new EmbedBuilder()
      .setColor(opts.color ?? cfg.color)
      .setTitle(`${cfg.emoji} [${opts.category}] ${opts.title}`)
      .setTimestamp(now)
      .setFooter({ text: `HOTH CLONER • ${now.toLocaleString('pt-BR')}` });

    if (opts.description) embed.setDescription(opts.description);

    if (opts.userId || opts.username) {
      embed.addFields({
        name: 'Usuário',
        value: opts.userId
          ? `<@${opts.userId}> (\`${opts.username ?? 'desconhecido'}\`)`
          : opts.username ?? 'desconhecido',
        inline: true,
      });
    }

    if (opts.fields?.length) {
      embed.addFields(opts.fields);
    }

    await (channel as TextChannel).send({ embeds: [embed] });
  } catch {
    // Silently ignore — admin log failure must never break bot flow
  }
}

// ─── Convenience helpers ──────────────────────────────────────────────────────

/** Bot ficou online */
export function logBotOnline(tag: string, guildCount: number): Promise<void> {
  return sendAdminLog({
    category: 'SISTEMA',
    title: 'Bot Online',
    description: `Bot autenticado e pronto para receber interações.`,
    fields: [
      { name: 'Conta', value: `\`${tag}\``, inline: true },
      { name: 'Servidores', value: `${guildCount}`, inline: true },
      { name: 'Node.js', value: `\`${process.version}\``, inline: true },
    ],
  });
}

/** Bot está reiniciando (antes de sair) */
export function logBotRestart(reason: string): Promise<void> {
  return sendAdminLog({
    category: 'SISTEMA',
    title: 'Bot Reiniciando',
    description: `\`\`\`${reason.substring(0, 400)}\`\`\``,
    color: 0xF59E0B,
  });
}

/** Erro fatal / exceção não tratada */
export function logFatalError(err: Error): Promise<void> {
  return sendAdminLog({
    category: 'ERRO',
    title: 'Erro Fatal',
    description: `\`\`\`${err.stack?.substring(0, 600) ?? err.message}\`\`\``,
  });
}

/** Clone iniciado */
export function logCloneStarted(opts: {
  requestId: string;
  userId: string;
  username: string;
  sourceId: string;
  targetId: string;
  priority: boolean;
  queuePosition: number;
}): Promise<void> {
  return sendAdminLog({
    category: 'CLONE',
    title: 'Clone Iniciado',
    userId: opts.userId,
    username: opts.username,
    fields: [
      { name: 'ID do Pedido', value: `\`${opts.requestId}\``, inline: true },
      { name: 'Prioridade', value: opts.priority ? '⭐ Premium' : 'Normal', inline: true },
      { name: 'Posição na fila', value: `#${opts.queuePosition}`, inline: true },
      { name: 'Origem', value: `\`${opts.sourceId}\``, inline: true },
      { name: 'Destino', value: `\`${opts.targetId}\``, inline: true },
    ],
  });
}

/** Clone concluído com sucesso */
export function logCloneSuccess(opts: {
  requestId: string;
  userId: string;
  username: string;
  guildName: string;
  sourceId: string;
  targetId: string;
  durationSec: number;
  rolesCreated: number;
  channelsCreated: number;
  emojisCloned: number;
  ticketsSkipped: number;
  templateLink: string | null;
}): Promise<void> {
  return sendAdminLog({
    category: 'CLONE',
    title: 'Clone Concluído ✅',
    userId: opts.userId,
    username: opts.username,
    color: 0x10B981,
    fields: [
      { name: 'Servidor', value: `${opts.guildName} (\`${opts.sourceId}\`)`, inline: false },
      { name: 'ID', value: `\`${opts.requestId}\``, inline: true },
      { name: 'Duração', value: `${opts.durationSec}s`, inline: true },
      { name: 'Destino', value: `\`${opts.targetId}\``, inline: true },
      {
        name: 'Resumo',
        value: [
          `> Cargos: **${opts.rolesCreated}**`,
          `> Canais: **${opts.channelsCreated}**`,
          `> Emojis: **${opts.emojisCloned}**`,
          opts.ticketsSkipped > 0 ? `> Tickets ignorados: **${opts.ticketsSkipped}**` : '',
        ].filter(Boolean).join('\n'),
        inline: false,
      },
      {
        name: 'Template',
        value: opts.templateLink ? `[Abrir](${opts.templateLink})` : 'Não gerado',
        inline: true,
      },
    ],
  });
}

/** Clone falhou */
export function logCloneFailed(opts: {
  requestId: string;
  userId: string;
  username: string;
  sourceId: string;
  targetId: string;
  durationSec: number;
  error: string;
  rolesCreated: number;
  channelsCreated: number;
}): Promise<void> {
  return sendAdminLog({
    category: 'ERRO',
    title: 'Clone Falhou ❌',
    userId: opts.userId,
    username: opts.username,
    color: 0xEF4444,
    fields: [
      { name: 'ID', value: `\`${opts.requestId}\``, inline: true },
      { name: 'Duração até falha', value: `${opts.durationSec}s`, inline: true },
      { name: 'Origem', value: `\`${opts.sourceId}\``, inline: true },
      { name: 'Destino', value: `\`${opts.targetId}\``, inline: true },
      {
        name: 'O que foi feito',
        value: `> Cargos: **${opts.rolesCreated}** | Canais: **${opts.channelsCreated}**`,
        inline: false,
      },
      {
        name: 'Erro',
        value: `\`\`\`${opts.error.substring(0, 400)}\`\`\``,
        inline: false,
      },
    ],
  });
}

/** Token inválido (401) — possível tentativa com token falso */
export function logInvalidToken(opts: {
  userId: string;
  username: string;
  sourceId: string;
  tokenPreview: string;
}): Promise<void> {
  // Track suspicious attempts
  const key = opts.userId;
  const now = Date.now();
  const entry = suspiciousTracker.get(key) ?? { count: 0, firstSeen: now };
  entry.count++;
  suspiciousTracker.set(key, entry);

  const isSuspicious = entry.count >= 3;

  return sendAdminLog({
    category: 'SEGURANÇA',
    title: isSuspicious
      ? `⚠️ TOKEN INVÁLIDO REPETIDO (${entry.count}x)`
      : 'Token Inválido (401)',
    userId: opts.userId,
    username: opts.username,
    color: isSuspicious ? 0xFF0000 : 0xEF4444,
    description: isSuspicious
      ? `🚨 **Usuário tentou ${entry.count} vezes com token inválido nos últimos minutos!**`
      : undefined,
    fields: [
      { name: 'Servidor alvo', value: `\`${opts.sourceId}\``, inline: true },
      { name: 'Token (preview)', value: `\`${opts.tokenPreview}\``, inline: true },
      { name: 'Tentativas', value: `${entry.count}`, inline: true },
    ],
  });
}

/** Conta sem acesso ao servidor (403) */
export function logUnauthorizedAccess(opts: {
  userId: string;
  username: string;
  accountName: string;
  sourceId: string;
}): Promise<void> {
  return sendAdminLog({
    category: 'SEGURANÇA',
    title: 'Acesso Negado ao Servidor (403)',
    userId: opts.userId,
    username: opts.username,
    fields: [
      { name: 'Conta usada', value: `\`${opts.accountName}\``, inline: true },
      { name: 'Servidor alvo', value: `\`${opts.sourceId}\``, inline: true },
    ],
    description: 'A conta fornecida não é membro do servidor de origem.',
  });
}

/** Rate limit detectado */
export function logRateLimit(opts: {
  requestId: string;
  url: string;
  waitMs: number;
  attempt: number;
}): Promise<void> {
  return sendAdminLog({
    category: 'SEGURANÇA',
    title: `Rate Limit (429) — tentativa ${opts.attempt}`,
    color: 0xF59E0B,
    fields: [
      { name: 'Pedido', value: `\`${opts.requestId}\``, inline: true },
      { name: 'Aguardando', value: `${opts.waitMs}ms`, inline: true },
      { name: 'Endpoint', value: `\`${opts.url.replace('https://discord.com/api/v10', '')}\``, inline: false },
    ],
  });
}

/** Servidor adicionado à blacklist */
export function logBlacklistAdd(opts: {
  guildId: string;
  reason: string;
  addedBy: string;
}): Promise<void> {
  return sendAdminLog({
    category: 'SEGURANÇA',
    title: 'Servidor Bloqueado (Blacklist)',
    color: 0xEF4444,
    fields: [
      { name: 'Guild ID', value: `\`${opts.guildId}\``, inline: true },
      { name: 'Por', value: opts.addedBy, inline: true },
      { name: 'Motivo', value: opts.reason, inline: false },
    ],
  });
}

/** Servidor removido da blacklist */
export function logBlacklistRemove(opts: {
  guildId: string;
  removedBy: string;
}): Promise<void> {
  return sendAdminLog({
    category: 'SEGURANÇA',
    title: 'Servidor Desbloqueado (Blacklist)',
    color: 0x10B981,
    fields: [
      { name: 'Guild ID', value: `\`${opts.guildId}\``, inline: true },
      { name: 'Por', value: opts.removedBy, inline: true },
    ],
  });
}

/** Limpa o tracker de atividade suspeita (chamar periodicamente) */
export function clearSuspiciousTracker(): void {
  const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
  for (const [key, entry] of suspiciousTracker.entries()) {
    if (entry.firstSeen < tenMinutesAgo) suspiciousTracker.delete(key);
  }
}
