/**
 * HOTH VENDAS — Sistema de Carrinho por Thread Privada
 *
 * Fluxo:
 * 1. Usuario clica Comprar → bot cria thread privada
 * 2. Dentro da thread: embed com produto + botoes de quantidade + gerar PIX
 * 3. Pagamento confirmado → entrega na thread (ou DM) → thread deletada apos 2min
 */

import {
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  TextChannel,
  ThreadChannel,
  BaseInteraction,
  ButtonInteraction,
  StringSelectMenuInteraction,
} from 'discord.js';
import { logger } from './logger';
import {
  getProductById,
  getStockCount,
  formatBRL,
  createPendingPayment,
  type Product,
  type ProductVariation,
} from './store';
import { createPixPayment } from './mercadopago';
import { addToPollQueue } from './paymentPoller';
import { logPedido, logNotify, logEstoque } from './botLogs';

// ─── Active carts: threadId → cart data ──────────────────────────────────────

interface CartData {
  threadId: string;
  userId: string;
  userTag: string;
  productId: string;
  variationId: string;
  productName: string;
  variationName: string;
  quantity: number;
  unitPrice: number;    // centavos
  couponCode?: string;
  couponDiscount?: number; // percentual 0-100
  totalPrice: number;   // centavos (com desconto)
  status: 'open' | 'pending_payment' | 'paid' | 'delivered';
  pixRef?: string;
  createdAt: number;
}

const activeCarts = new Map<string, CartData>();

// ─── Check if user already has open cart ─────────────────────────────────────

export function getUserOpenCart(userId: string): CartData | undefined {
  for (const cart of activeCarts.values()) {
    if (cart.userId === userId && (cart.status === 'open' || cart.status === 'pending_payment')) {
      return cart;
    }
  }
  return undefined;
}

// ─── Create Cart (Thread) ────────────────────────────────────────────────────

export async function createCart(
  interaction: ButtonInteraction | StringSelectMenuInteraction,
  productId: string,
  variationId: string,
): Promise<void> {
  const product = getProductById(productId);
  if (!product) {
    await interaction.reply({ content: 'Produto nao encontrado.', ephemeral: true });
    return;
  }

  if (!product.active) {
    await interaction.reply({ content: 'Este produto esta temporariamente indisponivel.', ephemeral: true });
    return;
  }

  const variation = product.variations.find(v => v.id === variationId);
  if (!variation) {
    await interaction.reply({ content: 'Variacao nao encontrada.', ephemeral: true });
    return;
  }

  const stock = getStockCount(productId, variationId);
  if (stock === 0) {
    await interaction.reply({ content: `**${product.name}** (${variation.name}) esta sem estoque.`, ephemeral: true });
    return;
  }

  // Check if user already has a cart open
  const existingCart = getUserOpenCart(interaction.user.id);
  if (existingCart) {
    await interaction.reply({
      content: `Voce ja possui um carrinho aberto. Finalize ou cancele antes de abrir outro.`,
      ephemeral: true,
    });
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  const channel = interaction.channel as TextChannel;
  if (!channel) {
    await interaction.editReply({ content: 'Erro: canal nao encontrado.' });
    return;
  }

  try {
    // Create private thread
    const thread = await channel.threads.create({
      name: `carrinho-${interaction.user.username}-${Date.now().toString(36).slice(-4)}`,
      autoArchiveDuration: 60,
      type: ChannelType.PrivateThread,
    });

    // Build cart data
    const cart: CartData = {
      threadId: thread.id,
      userId: interaction.user.id,
      userTag: interaction.user.tag,
      productId,
      variationId,
      productName: product.name,
      variationName: variation.name,
      quantity: 1,
      unitPrice: variation.price,
      totalPrice: variation.price,
      status: 'open',
      createdAt: Date.now(),
    };

    activeCarts.set(thread.id, cart);

    // Send cart embed inside thread
    await sendCartEmbed(thread, cart, product);

    // Reply to user with link to thread
    await interaction.editReply({
      content: `Carrinho criado! Acesse: <#${thread.id}>`,
    });

    logger.info(`[CART] Carrinho criado para ${interaction.user.tag} — ${product.name} (${variation.name})`);

    // Auto-delete after 5 min if not paid
    setTimeout(async () => {
      const currentCart = activeCarts.get(thread.id);
      if (currentCart && (currentCart.status === 'open' || currentCart.status === 'pending_payment')) {
        activeCarts.delete(thread.id);
        try {
          await thread.send({ content: 'Carrinho expirado (5 minutos sem pagamento). Sera excluido em 15 segundos.' });
          setTimeout(() => thread.delete().catch(() => {}), 15000);
        } catch {/* ignore */}
      }
    }, 5 * 60 * 1000);

  } catch (err: any) {
    logger.error(`[CART] Erro ao criar thread: ${err.message}`);
    await interaction.editReply({ content: `Erro ao criar carrinho: ${err.message}` });
  }
}

// ─── Send/Update Cart Embed ──────────────────────────────────────────────────

async function sendCartEmbed(thread: ThreadChannel, cart: CartData, product: Product): Promise<void> {
  const embed = new EmbedBuilder()
    .setColor(0x2b2d31)
    .setDescription(
      [
        `## Seu Carrinho`,
        '',
        `**Produto:** ${cart.productName}`,
        `**Variacao:** ${cart.variationName}`,
        `**Quantidade:** ${cart.quantity}`,
        `**Preco unitario:** ${formatBRL(cart.unitPrice)}`,
        cart.couponCode ? `**Cupom:** ${cart.couponCode} (-${cart.couponDiscount}%)` : '',
        '',
        `**Total:** ${formatBRL(cart.totalPrice)}`,
      ].filter(Boolean).join('\n')
    )
    .setFooter({ text: `HOTH VENDAS • Expira em 5 minutos` })
    .setTimestamp();

  if (product.imageUrl) embed.setThumbnail(product.imageUrl);

  const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`cart_qty_minus:${thread.id}`)
      .setLabel('-')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(cart.quantity <= 1),
    new ButtonBuilder()
      .setCustomId(`cart_qty_display:${thread.id}`)
      .setLabel(`${cart.quantity}`)
      .setStyle(ButtonStyle.Primary)
      .setDisabled(true),
    new ButtonBuilder()
      .setCustomId(`cart_qty_plus:${thread.id}`)
      .setLabel('+')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`cart_coupon:${thread.id}`)
      .setLabel('Cupom')
      .setStyle(ButtonStyle.Secondary),
  );

  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`cart_pay:${thread.id}`)
      .setLabel('Gerar PIX')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`cart_cancel:${thread.id}`)
      .setLabel('Cancelar')
      .setStyle(ButtonStyle.Danger),
  );

  await thread.send({ content: `<@${cart.userId}>`, embeds: [embed], components: [row1, row2] });
}

// ─── Handle Cart Buttons ─────────────────────────────────────────────────────

export async function handleCartButton(interaction: ButtonInteraction): Promise<boolean> {
  const { customId } = interaction;

  if (!customId.startsWith('cart_')) return false;

  const parts = customId.split(':');
  const action = parts[0]; // cart_qty_minus, cart_qty_plus, cart_pay, cart_cancel, cart_coupon
  const threadId = parts[1];

  const cart = activeCarts.get(threadId);
  if (!cart) {
    // Cart not in memory (bot restarted) — just delete the thread
    await interaction.update({ content: 'Carrinho expirado. Excluindo...', embeds: [], components: [] });
    setTimeout(() => {
      const thread = interaction.channel;
      if (thread) (thread as any).delete().catch(() => {});
    }, 5000);
    return true;
  }

  if (cart.userId !== interaction.user.id) {
    await interaction.reply({ content: 'Este carrinho nao e seu.', ephemeral: true });
    return true;
  }

  const product = getProductById(cart.productId);
  if (!product) {
    await interaction.reply({ content: 'Produto nao encontrado.', ephemeral: true });
    return true;
  }

  const variation = product.variations.find(v => v.id === cart.variationId);
  const maxStock = variation?.stock.length ?? 1;

  // ─── Quantity minus
  if (action === 'cart_qty_minus') {
    if (cart.quantity > 1) {
      cart.quantity--;
      recalcTotal(cart);
    }
    await interaction.update({ embeds: [buildCartEmbed(cart, product)], components: buildCartComponents(cart, threadId, maxStock) });
    return true;
  }

  // ─── Quantity plus
  if (action === 'cart_qty_plus') {
    if (cart.quantity < maxStock) {
      cart.quantity++;
      recalcTotal(cart);
    }
    await interaction.update({ embeds: [buildCartEmbed(cart, product)], components: buildCartComponents(cart, threadId, maxStock) });
    return true;
  }

  // ─── Coupon (show modal)
  if (action === 'cart_coupon') {
    const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder: AR } = await import('discord.js');
    const modal = new ModalBuilder()
      .setCustomId(`modal_cart_coupon:${threadId}`)
      .setTitle('Aplicar Cupom');
    modal.addComponents(
      new (AR as any)().addComponents(
        new TextInputBuilder()
          .setCustomId('coupon_code')
          .setLabel('Codigo do cupom')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: DESCONTO10')
          .setRequired(true)
          .setMaxLength(30)
      )
    );
    await interaction.showModal(modal);
    return true;
  }

  // ─── Pay (generate PIX)
  if (action === 'cart_pay') {
    await interaction.deferUpdate();
    cart.status = 'pending_payment';

    const externalRef = `cart_${threadId}_${Date.now()}`;
    const description = `${cart.productName} - ${cart.variationName} x${cart.quantity}`;

    const pixResult = await createPixPayment(cart.totalPrice, description, externalRef);

    if (!pixResult.success || (!pixResult.qrCode && !pixResult.ticketUrl)) {
      await interaction.followUp({ content: `Erro ao gerar pagamento: ${pixResult.error || 'desconhecido'}.\nCarrinho sera fechado em 30 segundos.` });
      cart.status = 'open';
      setTimeout(() => {
        activeCarts.delete(threadId);
        const thread = interaction.channel;
        if (thread) (thread as any).delete().catch(() => {});
      }, 30000);
      return true;
    }

    cart.pixRef = externalRef;

    // Save pending payment
    createPendingPayment({
      mpPaymentId: pixResult.paymentId ?? undefined,
      mpExternalRef: externalRef,
      productId: cart.productId,
      variationId: cart.variationId,
      buyerId: cart.userId,
      buyerTag: cart.userTag,
      price: cart.totalPrice,
      qrCode: pixResult.qrCode,
      qrCodeBase64: pixResult.qrCodeBase64,
    });

    // Build payment embed
    const pixEmbed = new EmbedBuilder()
      .setColor(0x00D26A)
      .setDescription(
        [
          `## Pagamento PIX`,
          '',
          `**Produto:** ${cart.productName} (${cart.variationName})`,
          `**Quantidade:** ${cart.quantity}`,
          `**Total:** ${formatBRL(cart.totalPrice)}`,
          '',
          pixResult.method === 'mp' && pixResult.qrCode
            ? '> Escaneie o QR Code ou copie o codigo PIX abaixo:'
            : '> Clique no botao abaixo para pagar via PIX no Mercado Pago:',
          '',
          pixResult.method === 'mp' && pixResult.qrCode
            ? `\`\`\`${pixResult.qrCode}\`\`\``
            : '',
          '',
          'Apos o pagamento, abra um **ticket** para solicitar a ativacao.',
          '',
          '`Expira em 10 minutos`',
        ].filter(Boolean).join('\n')
      )
      .setFooter({ text: `HOTH VENDAS • ${pixResult.method === 'mp' ? 'PIX Direto' : 'Checkout Pro'}` });

    // QR Code image (real PIX from MP or generated from URL)
    const files: any[] = [];
    if (pixResult.qrCodeBase64) {
      const { AttachmentBuilder } = await import('discord.js');
      const qrBuffer = Buffer.from(pixResult.qrCodeBase64, 'base64');
      files.push(new AttachmentBuilder(qrBuffer, { name: 'qrcode.png' }));
      pixEmbed.setImage('attachment://qrcode.png');
    }

    // Buttons
    const { ActionRowBuilder: AR, ButtonBuilder: BB, ButtonStyle: BS } = await import('discord.js');
    const payRow = new AR().addComponents(
      ...(pixResult.ticketUrl
        ? [new BB().setLabel('Pagar agora').setStyle(BS.Link).setURL(pixResult.ticketUrl)]
        : []),
      new BB().setCustomId(`cart_cancel:${threadId}`).setLabel('Cancelar').setStyle(BS.Danger),
    );

    await interaction.editReply({ embeds: [pixEmbed], components: [payRow], files });
    logger.info(`[CART] Pagamento gerado — ${cart.userTag} — ${description} — ${formatBRL(cart.totalPrice)} — Metodo: ${pixResult.method}`);
    logPedido(`**Pagamento gerado**\n\n**Produto:** ${cart.productName} (${cart.variationName})\n**Comprador:** <@${cart.userId}> (\`${cart.userTag}\`)\n**Valor:** ${formatBRL(cart.totalPrice)}\n**Metodo:** ${pixResult.method}\n**Ref:** \`${externalRef}\``);

    // Adiciona ao polling para verificar aprovacao (funciona com e sem paymentId)
    addToPollQueue(pixResult.paymentId, externalRef);

    return true;
  }

  // ─── Cancel
  if (action === 'cart_cancel') {
    activeCarts.delete(threadId);
    await interaction.update({ content: 'Carrinho cancelado. Este canal sera excluido em 10 segundos.', embeds: [], components: [] });
    setTimeout(() => {
      const thread = interaction.channel;
      if (thread) (thread as any).delete().catch(() => {});
    }, 10000);
    return true;
  }

  return false;
}

// ─── Handle Coupon Modal ─────────────────────────────────────────────────────

export async function handleCartCouponModal(interaction: any): Promise<boolean> {
  if (!interaction.isModalSubmit()) return false;
  if (!interaction.customId.startsWith('modal_cart_coupon:')) return false;

  const threadId = interaction.customId.split(':')[1];
  const cart = activeCarts.get(threadId);
  if (!cart) {
    await interaction.reply({ content: 'Carrinho expirado.', ephemeral: true });
    return true;
  }

  const code = interaction.fields.getTextInputValue('coupon_code').trim().toUpperCase();

  // Load coupons from store
  const { getCoupons } = await import('./store.js');
  const coupons = getCoupons();
  const coupon = coupons.find((c: any) => c.code === code && c.active);

  if (!coupon) {
    await interaction.reply({ content: `Cupom "${code}" invalido ou expirado.`, ephemeral: true });
    return true;
  }

  // Check if coupon is for this product (or universal)
  if (coupon.productId && coupon.productId !== cart.productId) {
    await interaction.reply({ content: `Este cupom nao se aplica a este produto.`, ephemeral: true });
    return true;
  }

  cart.couponCode = code;
  cart.couponDiscount = coupon.discount;
  recalcTotal(cart);

  const product = getProductById(cart.productId)!;
  await interaction.update({
    embeds: [buildCartEmbed(cart, product)],
    components: buildCartComponents(cart, threadId, product.variations.find(v => v.id === cart.variationId)?.stock.length ?? 1),
  });

  return true;
}

// ─── Get cart for delivery ───────────────────────────────────────────────────

export function getCartByPixRef(ref: string): CartData | undefined {
  for (const cart of activeCarts.values()) {
    if (cart.pixRef === ref) return cart;
  }
  return undefined;
}

export function markCartDelivered(threadId: string): void {
  const cart = activeCarts.get(threadId);
  if (cart) cart.status = 'delivered';
  // Clean up after 2 min
  setTimeout(() => activeCarts.delete(threadId), 120000);
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function recalcTotal(cart: CartData): void {
  let total = cart.unitPrice * cart.quantity;
  if (cart.couponDiscount && cart.couponDiscount > 0) {
    total = Math.round(total * (1 - cart.couponDiscount / 100));
  }
  cart.totalPrice = total;
}

function buildCartEmbed(cart: CartData, product: Product): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(0x2b2d31)
    .setDescription(
      [
        `## Seu Carrinho`,
        '',
        `**Produto:** ${cart.productName}`,
        `**Variacao:** ${cart.variationName}`,
        `**Quantidade:** ${cart.quantity}`,
        `**Preco unitario:** ${formatBRL(cart.unitPrice)}`,
        cart.couponCode ? `**Cupom:** ${cart.couponCode} (-${cart.couponDiscount}%)` : '',
        '',
        `**Total:** ${formatBRL(cart.totalPrice)}`,
      ].filter(Boolean).join('\n')
    )
    .setFooter({ text: `HOTH VENDAS • Carrinho` })
    .setTimestamp();

  if (product.imageUrl) embed.setThumbnail(product.imageUrl);
  return embed;
}

function buildCartComponents(cart: CartData, threadId: string, maxStock: number): ActionRowBuilder<ButtonBuilder>[] {
  const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`cart_qty_minus:${threadId}`)
      .setLabel('-')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(cart.quantity <= 1),
    new ButtonBuilder()
      .setCustomId(`cart_qty_display:${threadId}`)
      .setLabel(`${cart.quantity}`)
      .setStyle(ButtonStyle.Primary)
      .setDisabled(true),
    new ButtonBuilder()
      .setCustomId(`cart_qty_plus:${threadId}`)
      .setLabel('+')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(cart.quantity >= maxStock),
    new ButtonBuilder()
      .setCustomId(`cart_coupon:${threadId}`)
      .setLabel('Cupom')
      .setStyle(ButtonStyle.Secondary),
  );

  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`cart_pay:${threadId}`)
      .setLabel(`Pagar ${formatBRL(cart.totalPrice)}`)
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`cart_cancel:${threadId}`)
      .setLabel('Cancelar')
      .setStyle(ButtonStyle.Danger),
  );

  return [row1, row2];
}
