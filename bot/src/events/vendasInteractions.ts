/**
 * HOTH VENDAS — Interaction Handlers
 *
 * Processa botões, select menus e modais do sistema de vendas.
 * Fluxo: Botão Comprar → Gera PIX → Webhook confirma → DM entrega
 */

// Track quem já votou no feedback (messageId → Set de userIds)
const feedbackVoters = new Map<string, Set<string>>();

import {
  BaseInteraction,
  ButtonInteraction,
  StringSelectMenuInteraction,
  ModalSubmitInteraction,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import { logger } from '../utils/logger';
import {
  getProductById,
  createProduct,
  addStock,
  getStockCount,
  createPendingPayment,
  formatBRL,
  getConfig,
} from '../utils/store';
import { createCart, handleCartButton, handleCartCouponModal } from '../utils/carrinho';
import { createPixPayment } from '../utils/mercadopago';
import { addToPollQueue } from '../utils/paymentPoller';
import { logPedido, logNotify } from '../utils/botLogs';

// Gera ID único para referência externa
function genRef(): string {
  return `hoth_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Handler central — chamado do interactionCreate.ts quando customId começa com "vendas_" ou "modal_vendas_"
 */
export async function handleVendasInteraction(interaction: BaseInteraction): Promise<boolean> {
  // ─── BUTTONS ────────────────────────────────────────────────────────
  if (interaction.isButton()) {
    const { customId } = interaction;

    // Feedback "Real ou Fake" — contador em tempo real (1 voto por usuario)
    if (customId === 'vendas_feedback_real' || customId === 'vendas_feedback_fake') {
      const isReal = customId === 'vendas_feedback_real';
      const msg = interaction.message;
      const msgId = msg.id;
      const userId = interaction.user.id;
      const guild = interaction.guild;

      // Verificar se já votou
      if (!feedbackVoters.has(msgId)) feedbackVoters.set(msgId, new Set());
      const voters = feedbackVoters.get(msgId)!;

      if (voters.has(userId)) {
        await interaction.reply({ content: 'Voce ja votou neste painel.', ephemeral: true });
        return true;
      }
      voters.add(userId);

      const currentEmbed = msg.embeds[0];
      if (!currentEmbed?.description) {
        await interaction.reply({ content: 'Erro ao processar.', ephemeral: true });
        return true;
      }

      // Parse counters from embed
      const counterMatch = currentEmbed.description.match(/\*\*Real:\*\* `(\d+)` \| \*\*Fake:\*\* `(\d+)`/);
      let realCount = counterMatch ? parseInt(counterMatch[1]) : 0;
      let fakeCount = counterMatch ? parseInt(counterMatch[2]) : 0;

      if (isReal) realCount++;
      else fakeCount++;

      // Rebuild description with updated counter
      const newDesc = currentEmbed.description.replace(
        /\*\*Real:\*\* `\d+` \| \*\*Fake:\*\* `\d+`/,
        `**Real:** \`${realCount}\` | **Fake:** \`${fakeCount}\``
      );

      const { EmbedBuilder: EB, ChannelType, PermissionsBitField } = await import('discord.js');
      const updatedEmbed = EB.from(currentEmbed).setDescription(newDesc);
      await msg.edit({ embeds: [updatedEmbed] });

      if (isReal) {
        await interaction.reply({
          content: `Voce votou **REAL**. Obrigado pela confianca!`,
          ephemeral: true,
        });
      } else {
        // FAKE — abrir ticket automaticamente + travar usuario
        await interaction.deferReply({ ephemeral: true });

        if (guild) {
          try {
            const member = await guild.members.fetch(userId);

            // Remover todos os cargos (travar de ver outros canais)
            const rolesToRemove = member.roles.cache.filter(r => r.id !== guild.id && !r.managed);
            for (const [, role] of rolesToRemove) {
              await member.roles.remove(role).catch(() => {});
            }

            // Criar ticket privado — só o usuario e staff veem
            const ticketName = `fake-${interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Date.now().toString(36).slice(-4)}`;

            const permissionOverwrites: any[] = [
              { id: guild.id, deny: [PermissionsBitField.Flags.ViewChannel] },
              { id: userId, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory] },
            ];

            // Adicionar bot
            if (guild.members.me) {
              permissionOverwrites.push({
                id: guild.members.me.id,
                allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ManageChannels],
              });
            }

            const ticketChannel = await guild.channels.create({
              name: ticketName,
              type: ChannelType.GuildText,
              permissionOverwrites,
            });

            // Mensagem no ticket
            await ticketChannel.send({
              content: `<@${userId}>`,
              embeds: [
                new EB()
                  .setColor(0xEF4444)
                  .setDescription(
                    [
                      `**Voce votou FAKE no painel de feedback.**`,
                      '',
                      `Voce tem **5 minutos** para explicar o motivo neste canal.`,
                      '',
                      `Caso nao responda, sera **banido permanentemente**.`,
                      '',
                      `Seus acessos aos outros canais foram removidos temporariamente ate a equipe analisar.`,
                    ].join('\n')
                  )
                  .setFooter({ text: 'HOTH VENDAS | Feedback FAKE' })
                  .setTimestamp(),
              ],
            });

            await interaction.editReply({
              content: `Voce votou **FAKE**. Um ticket foi aberto: <#${ticketChannel.id}>. Voce tem 5 minutos para explicar.`,
            });

            // Timer de 5 minutos — se não responder, banir
            setTimeout(async () => {
              try {
                const messages = await ticketChannel.messages.fetch({ limit: 10 });
                const userMessages = messages.filter(m => m.author.id === userId);
                if (userMessages.size <= 0) {
                  // Nao respondeu — banir
                  await member.ban({ reason: 'Votou FAKE e nao explicou o motivo em 5 minutos' }).catch(() => {});
                  await ticketChannel.send({ content: `**${interaction.user.tag}** foi banido por nao responder.` });
                  setTimeout(() => ticketChannel.delete().catch(() => {}), 30000);
                }
              } catch {/* ignore */}
            }, 5 * 60 * 1000);

          } catch (err: any) {
            await interaction.editReply({ content: `Erro ao processar: ${err.message}` });
          }
        } else {
          await interaction.editReply({ content: 'Voce votou **FAKE**. Abra um ticket.' });
        }
      }
      return true;
    }

    // Termos de uso — aceitar
    if (customId === 'vendas_termos_aceitar') {
      const { getConfig } = await import('../utils/store.js');
      const config = getConfig();
      if (config.buyerRoleId && interaction.guild) {
        try {
          const member = await interaction.guild.members.fetch(interaction.user.id);
          if (!member.roles.cache.has(config.buyerRoleId)) {
            await member.roles.add(config.buyerRoleId);
          }
        } catch {/* ignore */}
      }
      await interaction.reply({
        content: `**${interaction.user.username}**, voce aceitou os termos de uso! Acesso liberado.`,
        ephemeral: true,
      });
      return true;
    }

    // Recarga — valor personalizado (abre modal)
    if (customId === 'vendas_recarga_custom') {
      const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder: AR } = await import('discord.js');
      const modal = new ModalBuilder()
        .setCustomId('modal_vendas_recarga_custom')
        .setTitle('Valor personalizado');
      modal.addComponents(
        new (AR as any)().addComponents(
          new TextInputBuilder()
            .setCustomId('recarga_valor')
            .setLabel('Valor em reais (ex: 15.00)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('15.00')
            .setRequired(true)
            .setMaxLength(10)
        )
      );
      await interaction.showModal(modal);
      return true;
    }

    // Sorteio — participar
    if (customId.startsWith('vendas_sorteio_participar:')) {
      const parts = customId.split(':');
      const sorteioId = parts[1];

      // Usa o embed atual para contar participantes
      const msg = interaction.message;
      const currentEmbed = msg.embeds[0];
      if (!currentEmbed) {
        await interaction.reply({ content: 'Erro ao processar sorteio.', ephemeral: true });
        return true;
      }

      // Buscar participantes do cache de reações ou usar description parsing
      // Abordagem simples: editar a descrição incrementando o contador
      const desc = currentEmbed.description || '';
      const participantMatch = desc.match(/`(\d+)x`\s*$/m);
      const currentCount = participantMatch ? parseInt(participantMatch[1]) : 0;
      const newCount = currentCount + 1;

      const newDesc = desc.replace(/Participantes\n`\d+x`/, `Participantes\n\`${newCount}x\``);

      const { EmbedBuilder: EB } = await import('discord.js');
      const updatedEmbed = EB.from(currentEmbed).setDescription(newDesc);

      await msg.edit({ embeds: [updatedEmbed] });
      await interaction.reply({
        content: `**${interaction.user.username}**, voce esta participando do sorteio! Boa sorte!`,
        ephemeral: true,
      });
      return true;
    }

    // Botão "Ver opções" — mostra variações com select menu
    if (customId.startsWith('vendas_options:')) {
      const productId = customId.split(':')[1];
      const product = getProductById(productId);
      if (!product) {
        await interaction.reply({ content: 'Produto nao encontrado.', ephemeral: true });
        return true;
      }

      if (!product.active) {
        await interaction.reply({ content: 'Este produto esta temporariamente indisponivel.', ephemeral: true });
        return true;
      }

      const options = product.variations.map(v => ({
        label: `${v.name} — ${formatBRL(v.price)}`,
        description: `Estoque: ${v.stock.length} disponivel${v.stock.length !== 1 ? 'is' : ''}`,
        value: `${product.id}:${v.id}`,
      }));

      const select = new StringSelectMenuBuilder()
        .setCustomId(`vendas_select_var:${productId}`)
        .setPlaceholder('Escolha uma opcao')
        .addOptions(options);

      const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);

      await interaction.reply({
        content: 'Escolha uma das opcoes abaixo',
        components: [row],
        ephemeral: true,
      });
      return true;
    }

    // Botão "Comprar" direto (produto com 1 variação) → abre carrinho thread
    if (customId.startsWith('vendas_buy:')) {
      const parts = customId.split(':');
      const productId = parts[1];
      const variationId = parts[2];
      await createCart(interaction, productId, variationId);
      return true;
    }

    // Botão "Pedir Estoque" — notifica admin
    if (customId.startsWith('vendas_pedir_estoque:')) {
      const productId = customId.split(':')[1];
      const product = getProductById(productId);
      const productName = product?.name || productId;

      await interaction.reply({
        content: `Sua solicitacao de estoque para **${productName}** foi enviada para a equipe. Voce sera notificado quando houver disponibilidade.`,
        ephemeral: true,
      });

      // Log no canal de estoque
      const { logEstoque } = await import('../utils/botLogs.js');
      logEstoque(
        [
          `**Solicitacao de Estoque**`,
          '',
          `**Produto:** ${productName}`,
          `**Solicitado por:** <@${interaction.user.id}> (\`${interaction.user.tag}\`)`,
          `**Canal:** <#${interaction.channelId}>`,
        ].join('\n')
      );
      return true;
    }

    // Botão "Solicitar Produto" — abre modal para descrever produto desejado
    if (customId === 'vendas_solicitar_estoque') {
      const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder: AR } = await import('discord.js');
      const modal = new ModalBuilder()
        .setCustomId('modal_vendas_solicitar_estoque')
        .setTitle('Solicitar Produto');
      modal.addComponents(
        new (AR as any)().addComponents(
          new TextInputBuilder()
            .setCustomId('estoque_produto')
            .setLabel('Qual produto voce deseja?')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Ex: Netflix, Nitro, Spotify...')
            .setRequired(true)
            .setMaxLength(100)
        ),
        new (AR as any)().addComponents(
          new TextInputBuilder()
            .setCustomId('estoque_detalhes')
            .setLabel('Detalhes adicionais (opcional)')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('Plano desejado, quantidade, preco maximo...')
            .setRequired(false)
            .setMaxLength(500)
        ),
      );
      await interaction.showModal(modal);
      return true;
    }

    // Cart buttons (quantity, pay, cancel, coupon)
    if (customId.startsWith('cart_')) {
      await handleCartButton(interaction);
      return true;
    }

    return false;
  }

  // ─── SELECT MENU ────────────────────────────────────────────────────
  if (interaction.isStringSelectMenu()) {
    const { customId, values } = interaction;

    if (customId.startsWith('vendas_select_var:')) {
      const [productId, variationId] = values[0].split(':');
      await createCart(interaction, productId, variationId);
      return true;
    }

    // Recarga de saldo — gerar PIX
    if (customId === 'vendas_recarga_select') {
      const amountCents = parseInt(values[0]);
      if (isNaN(amountCents) || amountCents < 100) {
        await interaction.reply({ content: 'Valor invalido.', ephemeral: true });
        return true;
      }
      await handleRecarga(interaction, amountCents);
      return true;
    }

    return false;
  }

  // ─── MODALS ─────────────────────────────────────────────────────────
  if (interaction.isModalSubmit()) {
    const { customId } = interaction;

    // Modal de solicitacao de estoque
    if (customId === 'modal_vendas_solicitar_estoque') {
      const produto = interaction.fields.getTextInputValue('estoque_produto').trim();
      const detalhes = interaction.fields.getTextInputValue('estoque_detalhes')?.trim() || 'Nenhum';

      await interaction.reply({
        content: `Sua solicitacao de **${produto}** foi enviada para a equipe. Obrigado!`,
        ephemeral: true,
      });

      const { logEstoque } = await import('../utils/botLogs.js');
      logEstoque(
        [
          `**Nova Solicitacao de Produto**`,
          '',
          `**Produto desejado:** ${produto}`,
          `**Detalhes:** ${detalhes}`,
          `**Solicitado por:** <@${interaction.user.id}> (\`${interaction.user.tag}\`)`,
        ].join('\n')
      );
      return true;
    }

    // Modal de recarga valor personalizado
    if (customId === 'modal_vendas_recarga_custom') {
      const valorStr = interaction.fields.getTextInputValue('recarga_valor').trim().replace(',', '.');
      const valor = parseFloat(valorStr);
      if (isNaN(valor) || valor < 1 || valor > 500) {
        await interaction.reply({ content: 'Valor invalido. Minimo R$ 1,00, maximo R$ 500,00.', ephemeral: true });
        return true;
      }
      const amountCents = Math.round(valor * 100);
      await handleRecarga(interaction, amountCents);
      return true;
    }

    // Cart coupon modal
    if (customId.startsWith('modal_cart_coupon:')) {
      await handleCartCouponModal(interaction);
      return true;
    }

    // Modal de criar produto
    if (customId === 'modal_vendas_criar_produto') {
      await interaction.deferReply({ ephemeral: true });
      const name = interaction.fields.getTextInputValue('product_name').trim();
      const description = interaction.fields.getTextInputValue('product_description').trim();
      const priceStr = interaction.fields.getTextInputValue('product_price').trim().replace(',', '.');
      const imageUrl = interaction.fields.getTextInputValue('product_image').trim() || undefined;

      const price = parseFloat(priceStr);
      if (isNaN(price) || price <= 0) {
        await interaction.editReply({ content: 'Preco invalido. Use formato: 1.50 ou 10.00' });
        return true;
      }

      const product = createProduct({
        name,
        description,
        imageUrl,
        createdBy: interaction.user.id,
      });

      // Criar variação padrão automaticamente com o preço informado
      const { addVariation } = await import('../utils/store.js');
      addVariation(product.id, { name: 'Padrao', price: Math.round(price * 100) });

      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setTitle('Produto Criado')
            .setColor(0x10B981)
            .addFields(
              { name: 'Nome', value: product.name, inline: true },
              { name: 'Preco', value: `R$ ${price.toFixed(2).replace('.', ',')}`, inline: true },
              { name: 'ID', value: `\`${product.id}\``, inline: true },
            )
            .setDescription(
              '**Proximos passos:**\n' +
              `> Adicione estoque: \`/vendas estoque\` → selecione o produto\n` +
              `> Publique no canal: \`/vendas publicar\` → selecione o produto\n\n` +
              `Se quiser variacoes (ex: 1 Mes, 3 Meses), use \`/vendas variacao\``
            ),
        ],
      });
      return true;
    }

    // Modal de adicionar estoque
    if (customId.startsWith('modal_vendas_estoque:')) {
      await interaction.deferReply({ ephemeral: true });
      const parts = customId.split(':');
      const productId = parts[1];
      const variationId = parts[2];

      const raw = interaction.fields.getTextInputValue('stock_items');
      const items = raw.split('\n').map(l => l.trim()).filter(l => l.length > 0);

      if (items.length === 0) {
        await interaction.editReply({ content: 'Nenhum item valido encontrado.' });
        return true;
      }

      const newTotal = addStock(productId, variationId, items);
      await interaction.editReply({
        content: `**${items.length}** itens adicionados ao estoque. Total agora: **${newTotal}**`,
      });
      return true;
    }

    return false;
  }

  return false;
}

// ─── Buy Flow ─────────────────────────────────────────────────────────────────

async function handleBuyFlow(
  interaction: ButtonInteraction | StringSelectMenuInteraction,
  productId: string,
  variationId: string,
): Promise<void> {
  await interaction.deferReply({ ephemeral: true });

  const product = getProductById(productId);
  if (!product) {
    await interaction.editReply({ content: 'Produto nao encontrado.' });
    return;
  }

  const variation = product.variations.find(v => v.id === variationId);
  if (!variation) {
    await interaction.editReply({ content: 'Variacao nao encontrada.' });
    return;
  }

  // Verificar estoque
  const stock = getStockCount(productId, variationId);
  if (stock === 0) {
    await interaction.editReply({
      embeds: [
        new EmbedBuilder()
          .setTitle('Produto Esgotado')
          .setDescription(`**${product.name}** (${variation.name}) esta sem estoque no momento.`)
          .setColor(0xEF4444),
      ],
    });
    return;
  }

  // Gerar cobrança PIX
  const externalRef = genRef();
  const description = `${product.name} - ${variation.name}`;

  const pixResult = await createPixPayment(
    variation.price,
    description,
    externalRef,
  );

  if (!pixResult.success || !pixResult.qrCode) {
    await interaction.editReply({
      content: `Erro ao gerar pagamento PIX: ${pixResult.error || 'Erro desconhecido'}.\nVerifique se o Mercado Pago esta configurado.`,
    });
    return;
  }

  // Salvar pagamento pendente
  createPendingPayment({
    mpPaymentId: pixResult.paymentId ?? undefined,
    mpExternalRef: externalRef,
    productId,
    variationId,
    buyerId: interaction.user.id,
    buyerTag: interaction.user.tag,
    price: variation.price,
    qrCode: pixResult.qrCode,
    qrCodeBase64: pixResult.qrCodeBase64,
  });

  logger.info(`[VENDAS] PIX gerado — ${interaction.user.tag} comprando ${product.name} (${variation.name}) — Ref: ${externalRef}`);

  // Enviar embed com PIX
  const pixEmbed = new EmbedBuilder()
    .setTitle('Pagamento PIX Gerado')
    .setColor(0x00D26A)
    .setDescription(
      [
        `**Produto:** ${product.name}`,
        `**Variacao:** ${variation.name}`,
        `**Valor:** ${formatBRL(variation.price)}`,
        '',
        '**Copie o codigo PIX abaixo:**',
        `\`\`\`${pixResult.qrCode}\`\`\``,
        '',
        'Este PIX expira em **30 minutos**.',
        '',
        'Apos o pagamento, voce recebera o produto automaticamente na sua DM.',
      ].join('\n')
    )
    .setFooter({ text: `Ref: ${externalRef}` })
    .setTimestamp();

  if (pixResult.ticketUrl) {
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setLabel('Abrir QR Code')
        .setStyle(ButtonStyle.Link)
        .setURL(pixResult.ticketUrl),
    );
    await interaction.editReply({ embeds: [pixEmbed], components: [row] });
  } else {
    await interaction.editReply({ embeds: [pixEmbed] });
  }
}

// ─── Recarga de Saldo — Gerar PIX ────────────────────────────────────────────

async function handleRecarga(
  interaction: StringSelectMenuInteraction | ModalSubmitInteraction,
  amountCents: number,
): Promise<void> {
  await interaction.deferReply({ ephemeral: true });

  const externalRef = `recarga_${interaction.user.id}_${Date.now()}`;
  const description = `Recarga de saldo — ${formatBRL(amountCents)}`;

  const pixResult = await createPixPayment(amountCents, description, externalRef);

  if (!pixResult.success || (!pixResult.qrCode && !pixResult.ticketUrl)) {
    await interaction.editReply({ content: `Erro ao gerar pagamento: ${pixResult.error || 'desconhecido'}.` });
    return;
  }

  // Salvar como pending payment tipo recarga
  createPendingPayment({
    mpPaymentId: pixResult.paymentId ?? undefined,
    mpExternalRef: externalRef,
    productId: '__RECARGA__',
    variationId: '__RECARGA__',
    buyerId: interaction.user.id,
    buyerTag: interaction.user.tag,
    price: amountCents,
    type: 'recarga',
    qrCode: pixResult.qrCode,
    qrCodeBase64: pixResult.qrCodeBase64,
  });

  // Adicionar ao polling
  addToPollQueue(pixResult.paymentId, externalRef);

  // Embed do PIX
  const pixEmbed = new EmbedBuilder()
    .setColor(0x00D26A)
    .setDescription(
      [
        `## Recarga de Saldo`,
        '',
        `**Valor:** ${formatBRL(amountCents)}`,
        '',
        pixResult.method === 'mp'
          ? '> Escaneie o QR Code ou copie o codigo PIX abaixo:'
          : '> Clique no botao abaixo para pagar via PIX:',
        '',
        pixResult.method === 'mp' && pixResult.qrCode
          ? `\`\`\`${pixResult.qrCode}\`\`\``
          : '',
        '',
        'Apos o pagamento, o saldo sera creditado automaticamente.',
        '',
        '`Expira em 10 minutos`',
      ].filter(Boolean).join('\n')
    )
    .setFooter({ text: `HOTH VENDAS • ${pixResult.method === 'mp' ? 'PIX Direto' : 'Checkout Pro'}` });

  // QR Code image
  const files: any[] = [];
  if (pixResult.qrCodeBase64) {
    const { AttachmentBuilder } = await import('discord.js');
    const qrBuffer = Buffer.from(pixResult.qrCodeBase64, 'base64');
    files.push(new AttachmentBuilder(qrBuffer, { name: 'qrcode.png' }));
    pixEmbed.setImage('attachment://qrcode.png');
  }

  const components: any[] = [];
  if (pixResult.ticketUrl) {
    const { ActionRowBuilder: AR, ButtonBuilder: BB, ButtonStyle: BS } = await import('discord.js');
    components.push(new AR().addComponents(
      new BB().setLabel('Pagar agora').setStyle(BS.Link).setURL(pixResult.ticketUrl),
    ));
  }

  await interaction.editReply({ embeds: [pixEmbed], components, files });
  logPedido(`**Recarga gerada**\n\n**Comprador:** <@${interaction.user.id}> (\`${interaction.user.tag}\`)\n**Valor:** ${formatBRL(amountCents)}\n**Metodo:** ${pixResult.method}\n**Ref:** \`${externalRef}\``);
}
