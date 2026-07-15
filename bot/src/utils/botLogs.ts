/**
 * HOTH — Sistema de Logs Centralizado
 *
 * Envia logs para os canais corretos baseado no tipo:
 * - system: bot online/offline, erros fatais
 * - pedidos: compras aprovadas/entregues
 * - notify: notificacoes para admins
 * - saidas: membros que sairam
 * - mensagens: mensagens deletadas/editadas
 * - trafego: membros entrando/saindo
 * - ticket: tickets abertos/fechados
 * - estoque: estoque atualizado/esgotado
 */

import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { ENV } from '../config/env';

let _client: Client | null = null;

export function initBotLogs(client: Client): void {
  _client = client;
}

type LogType = 'system' | 'pedidos' | 'notify' | 'saidas' | 'mensagens' | 'trafego' | 'ticket' | 'estoque';

const CHANNEL_MAP: Record<LogType, () => string> = {
  system: () => ENV.LOG_SYSTEM_CHANNEL_ID,
  pedidos: () => ENV.LOG_PEDIDOS_CHANNEL_ID,
  notify: () => ENV.LOG_NOTIFY_CHANNEL_ID,
  saidas: () => ENV.LOG_SAIDAS_CHANNEL_ID,
  mensagens: () => ENV.LOG_MENSAGENS_CHANNEL_ID,
  trafego: () => ENV.LOG_TRAFEGO_CHANNEL_ID,
  ticket: () => ENV.LOG_TICKET_CHANNEL_ID,
  estoque: () => ENV.LOG_ESTOQUE_CHANNEL_ID,
};

export async function sendLog(
  type: LogType,
  description: string,
  color: number = 0x2b2d31,
): Promise<void> {
  if (!_client) return;
  const channelId = CHANNEL_MAP[type]();
  if (!channelId) return;

  try {
    const channel = await _client.channels.fetch(channelId);
    if (!channel?.isTextBased()) return;

    const embed = new EmbedBuilder()
      .setColor(color)
      .setDescription(description)
      .setFooter({ text: `HOTH | ${type.toUpperCase()}` })
      .setTimestamp();

    await (channel as TextChannel).send({ embeds: [embed] });
  } catch {/* silently ignore */}
}

// ─── Convenience functions ───────────────────────────────────────────────────

export function logSystem(msg: string): Promise<void> {
  return sendLog('system', msg, 0x5865F2);
}

export function logPedido(msg: string): Promise<void> {
  return sendLog('pedidos', msg, 0x10B981);
}

export function logNotify(msg: string): Promise<void> {
  return sendLog('notify', msg, 0xF59E0B);
}

export function logSaida(msg: string): Promise<void> {
  return sendLog('saidas', msg, 0xEF4444);
}

export function logMensagem(msg: string): Promise<void> {
  return sendLog('mensagens', msg, 0x94A3B8);
}

export function logTrafego(msg: string): Promise<void> {
  return sendLog('trafego', msg, 0x5865F2);
}

export function logTicket(msg: string): Promise<void> {
  return sendLog('ticket', msg, 0xF59E0B);
}

export function logEstoque(msg: string): Promise<void> {
  return sendLog('estoque', msg, 0xEF4444);
}
