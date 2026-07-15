/**
 * HOTH VENDAS — Delivery System
 *
 * Quando o webhook do Mercado Pago confirma um pagamento:
 * 1. Busca o pending payment pela external_reference
 * 2. Pop um item do estoque
 * 3. Envia na DM do comprador
 * 4. Registra a venda
 * 5. Dá o cargo de comprador (se configurado)
 * 6. Envia log no canal de vendas admin
 */

import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { logger } from './logger';
import {
  findPendingByExternalRef,
  removePendingPayment,
  popStockItem,
  createSale,
  getProductById,
  getConfig,
  formatBRL,
  cleanExpiredPayments,
} from './store';
import { ENV } from '../config/env';
import { getPaymentStatus } from './mercadopago';
import { logPedido, logNotify } from './botLogs';
import { getCartByPixRef, markCartDelivered } from './carrinho';

let _client: Client | null = null;

export function initDelivery(client: Client): void {
  _client = client;
}

/**
 * Chamado quando o webhook confirma pagamento aprovado.
 */
export async function handlePaymentApproved(externalRef: string, paymentId: number): Promise<void> {
  if (!_client) {
    logger.error('[DELIVERY] Client não inicializado');
    return;
  }

  const pending = findPendingByExternalRef(externalRef);
  if (!pending) {
    logger.warn(`[DELIVERY] Pagamento ${paymentId} confirmado mas pending não encontrado (ref: ${externalRef})`);
    return;
  }

  // ── Recarga de saldo ──
  if (pending.productId === '__RECARGA__' || (pending as any).type === 'recarga') {
    logger.info(`[DELIVERY] Recarga de saldo confirmada — ${pending.buyerTag} — ${formatBRL(pending.price)}`);
    removePendingPayment(pending.id);

    // Creditar saldo
    const { addBalance, getBalance } = await import('./store.js');
    const newBalance = addBalance(pending.buyerId, pending.price);

    // Notificar comprador via DM
    try {
      const user = await _client.users.fetch(pending.buyerId);
      await user.send({
        embeds: [
          new EmbedBuilder()
            .setColor(0x10B981)
            .setDescription(
              [
                `## Saldo Adicionado`,
                '',
                `**Valor creditado:** ${formatBRL(pending.price)}`,
                `**Saldo atual:** ${formatBRL(newBalance)}`,
                '',
                '> Use seu saldo para comprar produtos na loja.',
              ].join('\n')
            )
            .setFooter({ text: 'HOTH VENDAS' })
            .setTimestamp(),
        ],
      });
    } catch {/* ignore DM errors */}

    // Log admin
    logPedido(`**Recarga confirmada**\n\n**Comprador:** <@${pending.buyerId}> (\`${pending.buyerTag}\`)\n**Valor:** ${formatBRL(pending.price)}\n**Saldo atual:** ${formatBRL(newBalance)}\n**Payment ID:** \`${paymentId}\``);

    // Log público no canal de entregas
    const config = getConfig();
    if (config.deliveryChannelId) {
      try {
        const deliveryChannel = await _client.channels.fetch(config.deliveryChannelId);
        if (deliveryChannel?.isTextBased()) {
          await (deliveryChannel as TextChannel).send({
            embeds: [
              new EmbedBuilder()
                .setColor(0x10B981)
                .setDescription(
                  [
                    `## Recarga Realizada`,
                    '',
                    `O usuario **${pending.buyerTag}** recarregou seu saldo com sucesso.`,
                    '',
                    `**Valor:** ${formatBRL(pending.price)}`,
                  ].join('\n')
                )
                .setFooter({ text: `HOTH VENDAS • ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` })
                .setTimestamp(),
            ],
          });
        }
      } catch {/* ignore */}
    }

    return;
  }

  const product = getProductById(pending.productId);
  if (!product) {
    logger.error(`[DELIVERY] Produto ${pending.productId} não encontrado para entrega`);
    return;
  }

  const variation = product.variations.find(v => v.id === pending.variationId);
  if (!variation) {
    logger.error(`[DELIVERY] Variação ${pending.variationId} não encontrada`);
    return;
  }

  // ── Check delivery type ──
  if (product.deliveryType === 'manual') {
    // Entrega manual — notificar admin e manter pendente
    logger.info(`[DELIVERY] Produto ${product.name} é entrega MANUAL — notificando admin`);
    logNotify(`**Pagamento confirmado (manual)**\n\n**Produto:** ${product.name} (${variation.name})\n**Comprador:** <@${pending.buyerId}> (\`${pending.buyerTag}\`)\n**Valor:** ${formatBRL(pending.price)}\n**Payment ID:** \`${paymentId}\`\n\nEntrega manual pendente — abra ticket para solicitar.`);
    removePendingPayment(pending.id);

    createSale({
      productId: pending.productId,
      variationId: pending.variationId,
      productName: product.name,
      variationName: variation.name,
      buyerId: pending.buyerId,
      buyerTag: pending.buyerTag,
      price: pending.price,
      deliveredItem: 'ENTREGA_MANUAL_PENDENTE',
      paymentId: String(paymentId),
      status: 'paid',
      paidAt: new Date().toISOString(),
    });

    logPedido(`**Venda registrada (manual)**\n\n**Produto:** ${product.name} (${variation.name})\n**Comprador:** <@${pending.buyerId}> (\`${pending.buyerTag}\`)\n**Valor:** ${formatBRL(pending.price)}\n**Payment ID:** \`${paymentId}\`\n\nAguardando abertura de ticket para ativacao.`);

    // Notificar comprador
    try {
      const user = await _client.users.fetch(pending.buyerId);
      await user.send({
        embeds: [
          new EmbedBuilder()
            .setColor(0x10B981)
            .setDescription(
              [
                `## Pagamento Confirmado`,
                '',
                `**Produto:** ${product.name} (${variation.name})`,
                `**Valor:** ${formatBRL(pending.price)}`,
                '',
                '> Abra um **ticket** no servidor para solicitar a ativacao no seu email.',
                '',
                'Nao fornecemos contas/emails — a ativacao e feita diretamente no **SEU** email.',
              ].join('\n')
            )
            .setFooter({ text: 'HOTH VENDAS' })
            .setTimestamp(),
        ],
      });
    } catch {/* ignore */}

    // Notificar canal de log admin
    const config = getConfig();
    if (config.salesLogChannelId) {
      try {
        const channel = await _client.channels.fetch(config.salesLogChannelId);
        if (channel?.isTextBased()) {
          await (channel as TextChannel).send({
            embeds: [
              new EmbedBuilder()
                .setColor(0xF59E0B)
                .setDescription(
                  [
                    '## Entrega Manual Pendente',
                    '',
                    `**Produto:** ${product.name} (${variation.name})`,
                    `**Comprador:** <@${pending.buyerId}> (\`${pending.buyerTag}\`)`,
                    `**Valor:** ${formatBRL(pending.price)}`,
                    `**Payment ID:** \`${paymentId}\``,
                    '',
                    '> Entregue manualmente e marque como concluido.',
                  ].join('\n')
                )
                .setFooter({ text: 'HOTH VENDAS' })
                .setTimestamp(),
            ],
          });
        }
      } catch {/* ignore */}
    }

    // Atualizar thread do carrinho (se existir)
    await updateCartThread(pending.mpExternalRef, `Pagamento confirmado! Abra um **ticket** para solicitar a ativacao.`);

    return;
  }

  // Pop item do estoque (auto delivery)
  const item = popStockItem(pending.productId, pending.variationId);
  if (!item) {
    logger.error(`[DELIVERY] ESTOQUE VAZIO para ${product.name} (${variation.name}) — pagamento ${paymentId} confirmado mas sem item para entregar!`);
    logNotify(`**ESTOQUE VAZIO**\n\n**Produto:** ${product.name} (${variation.name})\n**Comprador:** <@${pending.buyerId}> (\`${pending.buyerTag}\`)\n**Valor:** ${formatBRL(pending.price)}\n**Payment ID:** \`${paymentId}\`\n\nPagamento confirmado mas sem estoque para entregar!`);
    // Tenta notificar o comprador sobre o problema
    try {
      const user = await _client.users.fetch(pending.buyerId);
      await user.send({
        embeds: [
          new EmbedBuilder()
            .setColor(0xF59E0B)
            .setDescription(
              [
                `## Problema na Entrega`,
                '',
                `Seu pagamento de **${formatBRL(pending.price)}** foi confirmado, mas o produto **${product.name}** (${variation.name}) esta temporariamente sem estoque.`,
                '',
                'Um administrador foi notificado e voce recebera seu produto em breve.',
                '',
                `**Payment ID:** \`${paymentId}\``,
              ].join('\n')
            )
            .setFooter({ text: 'HOTH VENDAS' })
            .setTimestamp(),
        ],
      });
    } catch {/* ignore DM errors */}
    return;
  }

  // Registrar venda
  const sale = createSale({
    productId: pending.productId,
    variationId: pending.variationId,
    productName: product.name,
    variationName: variation.name,
    buyerId: pending.buyerId,
    buyerTag: pending.buyerTag,
    price: pending.price,
    deliveredItem: item,
    paymentId: String(paymentId),
    status: 'delivered',
    paidAt: new Date().toISOString(),
    deliveredAt: new Date().toISOString(),
  });

  // Remover pending
  removePendingPayment(pending.id);

  logger.success(`[DELIVERY] Entrega realizada — ${pending.buyerTag} recebeu ${product.name} (${variation.name})`);
  logPedido(`**Venda concluida**\n\n**Produto:** ${product.name} (${variation.name})\n**Comprador:** <@${pending.buyerId}> (\`${pending.buyerTag}\`)\n**Valor:** ${formatBRL(pending.price)}\n**Payment ID:** \`${paymentId}\`\n**Estoque restante:** ${variation.stock.length}`);

  // Enviar na DM do comprador
  try {
    const user = await _client.users.fetch(pending.buyerId);
    await user.send({
      embeds: [
        new EmbedBuilder()
          .setColor(0x10B981)
          .setDescription(
            [
              `## Entrega Realizada`,
              '',
              `**Produto:** ${product.name}`,
              `**Variacao:** ${variation.name}`,
              `**Valor pago:** ${formatBRL(pending.price)}`,
              '',
              '**Seu produto:**',
              `\`\`\`${item}\`\`\``,
              '',
              '> Nao compartilhe este conteudo com ninguem.',
              '> Em caso de problemas, abra um ticket no servidor.',
            ].join('\n')
          )
          .setFooter({ text: `HOTH VENDAS • ID: ${sale.id}` })
          .setTimestamp(),
      ],
    });
  } catch (err: any) {
    logger.warn(`[DELIVERY] Não foi possível enviar DM para ${pending.buyerTag}: ${err.message}`);
  }

  // Dar cargo de comprador (se configurado)
  const config = getConfig();
  if (config.buyerRoleId) {
    try {
      const guildId = ENV.DISCORD_TARGET_GUILD_ID || ENV.DISCORD_GUILD_IDS[0];
      if (guildId) {
        const guild = await _client.guilds.fetch(guildId);
        const member = await guild.members.fetch(pending.buyerId);
        await member.roles.add(config.buyerRoleId);
      }
    } catch {/* ignore role errors */}
  }

  // Embed público no canal #entregas
  if (config.deliveryChannelId) {
    try {
      const deliveryChannel = await _client.channels.fetch(config.deliveryChannelId);
      if (deliveryChannel?.isTextBased()) {
        const deliveryEmbed = new EmbedBuilder()
          .setColor(0x10B981)
          .setDescription(
            [
              `## Pedido Entregue`,
              '',
              `O usuario **${pending.buyerTag}** teve seu pedido entregue com sucesso.`,
              '',
              `**Produto:** \`1x ${product.name} - ${variation.name}\``,
              `**Valor:** ${formatBRL(pending.price)}`,
            ].join('\n')
          )
          .setFooter({ text: `HOTH VENDAS • ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` })
          .setTimestamp();

        const buttons = new (await import('discord.js')).ActionRowBuilder<any>().addComponents(
          new (await import('discord.js')).ButtonBuilder()
            .setLabel('Comprar')
            .setStyle(5)
            .setURL(`https://discord.com/channels/${ENV.DISCORD_TARGET_GUILD_ID || ENV.DISCORD_GUILD_IDS[0]}/${config.salesChannelId}`),
          new (await import('discord.js')).ButtonBuilder()
            .setLabel('Feedbacks')
            .setStyle(5)
            .setURL(config.feedbackChannelId
              ? `https://discord.com/channels/${ENV.DISCORD_TARGET_GUILD_ID || ENV.DISCORD_GUILD_IDS[0]}/${config.feedbackChannelId}`
              : `https://discord.com/channels/${ENV.DISCORD_TARGET_GUILD_ID || ENV.DISCORD_GUILD_IDS[0]}`),
        );

        await (deliveryChannel as TextChannel).send({ embeds: [deliveryEmbed], components: [buttons] });
      }
    } catch {/* ignore */}
  }

  // Log no canal de vendas admin
  if (config.salesLogChannelId) {
    try {
      const channel = await _client.channels.fetch(config.salesLogChannelId);
      if (channel?.isTextBased()) {
        await (channel as TextChannel).send({
          embeds: [
            new EmbedBuilder()
              .setColor(0x10B981)
              .setDescription(
                [
                  '## Nova Venda',
                  '',
                  `**Produto:** ${product.name} (${variation.name})`,
                  `**Valor:** ${formatBRL(pending.price)}`,
                  `**Comprador:** <@${pending.buyerId}> (\`${pending.buyerTag}\`)`,
                  `**Payment ID:** \`${paymentId}\``,
                  `**Estoque restante:** ${variation.stock.length}`,
                ].join('\n')
              )
              .setFooter({ text: 'HOTH VENDAS' })
              .setTimestamp(),
          ],
        });
      }
    } catch {/* ignore */}
  }

  // Atualizar thread do carrinho (se existir)
  await updateCartThread(pending.mpExternalRef, `Pagamento aprovado! Seu pedido foi entregue com sucesso.`);
}

// ─── Atualizar thread do carrinho após pagamento ─────────────────────────────

async function updateCartThread(externalRef: string, message: string): Promise<void> {
  if (!_client) return;

  const cart = getCartByPixRef(externalRef);
  if (!cart) return;

  try {
    const thread = await _client.channels.fetch(cart.threadId);
    if (!thread?.isTextBased()) return;

    // Enviar mensagem de confirmação
    await (thread as TextChannel).send({
      embeds: [
        new EmbedBuilder()
          .setColor(0x10B981)
          .setDescription(`## Pagamento Aprovado\n\n${message}`)
          .setFooter({ text: 'HOTH VENDAS' })
          .setTimestamp(),
      ],
    });

    // Marcar carrinho como entregue
    markCartDelivered(cart.threadId);

    // Deletar thread após 30 segundos
    setTimeout(async () => {
      try {
        const ch = await _client!.channels.fetch(cart.threadId);
        if (ch) await (ch as any).delete().catch(() => {});
      } catch {/* ignore */}
    }, 30000);

  } catch {/* ignore — thread pode já ter sido deletada */}
}
