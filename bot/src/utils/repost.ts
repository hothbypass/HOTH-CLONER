/**
 * HOTH VENDAS — Repost Automático
 *
 * Republica embeds de produtos periodicamente no canal configurado.
 * Intervalo configurável — padrão 6 horas.
 */

import { Client, TextChannel } from 'discord.js';
import { logger } from './logger';
import { getAllProducts, getConfig } from './store';
import { buildProductEmbed } from '../commands/vendas';

let _client: Client | null = null;
let repostInterval: NodeJS.Timeout | null = null;

const REPOST_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 horas

export function initRepost(client: Client): void {
  _client = client;

  // Primeira execução após 1 minuto (dar tempo do bot carregar)
  setTimeout(() => runRepost(), 60_000);

  // Repetir a cada 6h
  repostInterval = setInterval(() => runRepost(), REPOST_INTERVAL_MS);
  logger.info('[REPOST] Sistema de repost automatico inicializado (intervalo: 6h)');
}

async function runRepost(): Promise<void> {
  if (!_client) return;

  const config = getConfig();
  const products = getAllProducts();

  if (products.length === 0) return;

  for (const product of products) {
    // Só reposta se o produto tem um canal e mensagem anterior
    if (!product.channelId) continue;

    try {
      const channel = await _client.channels.fetch(product.channelId).catch(() => null);
      if (!channel?.isTextBased()) continue;

      // Deletar mensagem anterior se existir
      if (product.messageId) {
        try {
          const oldMsg = await (channel as TextChannel).messages.fetch(product.messageId);
          await oldMsg.delete();
        } catch {/* msg já deletada ou não encontrada */}
      }

      // Enviar nova mensagem
      const { embed, rows } = buildProductEmbed(product, config.footerText);
      const msg = await (channel as TextChannel).send({ embeds: [embed], components: rows });

      // Atualizar messageId no store
      const { updateProduct } = await import('./store.js');
      updateProduct(product.id, { messageId: msg.id });

    } catch (err: any) {
      logger.warn(`[REPOST] Erro ao repostar ${product.name}: ${err.message}`);
    }
  }

  logger.info(`[REPOST] ${products.length} produto(s) repostados`);
}

export function stopRepost(): void {
  if (repostInterval) {
    clearInterval(repostInterval);
    repostInterval = null;
  }
}
