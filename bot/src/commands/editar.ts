/**
 * HOTH VENDAS — Comando /editar
 * Edita qualquer produto: nome, descricao, preco, imagem, tipo de entrega.
 * Autocomplete para selecionar produto facilmente.
 */

import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits,
} from 'discord.js';
import {
  getProductById,
  getAllProducts,
  updateProduct,
  addVariation,
  removeVariation,
  formatBRL,
  type Product,
} from '../utils/store';

export const editarCommand = {
  data: new SlashCommandBuilder()
    .setName('editar')
    .setDescription('Edita um produto existente')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(opt =>
      opt.setName('produto_id')
        .setDescription('Selecione o produto')
        .setRequired(true)
        .setAutocomplete(true)
    ),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const productId = interaction.options.getString('produto_id', true);
    const product = getProductById(productId);

    if (!product) {
      await interaction.reply({ content: `Produto \`${productId}\` nao encontrado.`, ephemeral: true });
      return;
    }

    // Mostra painel de edicao com select menu
    const embed = buildEditEmbed(product);
    const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`edit_product_select:${productId}`)
        .setPlaceholder('O que deseja editar?')
        .addOptions([
          { label: 'Nome', value: 'nome', description: `Atual: ${product.name.slice(0, 50)}` },
          { label: 'Descricao', value: 'descricao', description: 'Editar descricao completa' },
          { label: 'Imagem', value: 'imagem', description: product.imageUrl ? 'Alterar URL' : 'Adicionar URL' },
          { label: 'Tipo de Entrega', value: 'entrega', description: `Atual: ${product.deliveryType || 'auto'}` },
          { label: 'Adicionar Variacao', value: 'add_var', description: 'Novo plano/variacao' },
          { label: 'Republicar', value: 'republicar', description: 'Republica o embed neste canal' },
        ])
    );

    await interaction.reply({ embeds: [embed], components: [selectRow], ephemeral: true });
  },
};

function buildEditEmbed(product: Product): EmbedBuilder {
  const vars = product.variations.map(v =>
    `\`${v.id}\` — ${v.name} — ${formatBRL(v.price)} (estoque: ${v.stock.length})`
  ).join('\n') || 'Nenhuma';

  return new EmbedBuilder()
    .setColor(0x2b2d31)
    .setDescription(
      [
        `**Editando:** ${product.name}`,
        `**ID:** \`${product.id}\``,
        '',
        `**Descricao:** ${product.description.slice(0, 100)}...`,
        `**Imagem:** ${product.imageUrl ? 'Sim' : 'Nao'}`,
        `**Entrega:** ${product.deliveryType || 'auto'}`,
        '',
        '**Variacoes:**',
        vars,
      ].join('\n')
    )
    .setFooter({ text: 'Selecione abaixo o que deseja editar' });
}

// ─── Handler para o select menu de edicao ────────────────────────────────────

export async function handleEditSelect(interaction: any): Promise<boolean> {
  if (!interaction.isStringSelectMenu()) return false;
  if (!interaction.customId.startsWith('edit_product_select:')) return false;

  const productId = interaction.customId.split(':')[1];
  const action = interaction.values[0];
  const product = getProductById(productId);
  if (!product) {
    await interaction.reply({ content: 'Produto nao encontrado.', ephemeral: true });
    return true;
  }

  // ─── Nome
  if (action === 'nome') {
    const modal = new ModalBuilder()
      .setCustomId(`modal_edit_nome:${productId}`)
      .setTitle('Editar Nome');
    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('new_name')
          .setLabel('Novo nome do produto')
          .setStyle(TextInputStyle.Short)
          .setValue(product.name)
          .setRequired(true)
          .setMaxLength(100)
      )
    );
    await interaction.showModal(modal);
    return true;
  }

  // ─── Descricao
  if (action === 'descricao') {
    const modal = new ModalBuilder()
      .setCustomId(`modal_edit_desc:${productId}`)
      .setTitle('Editar Descricao');
    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('new_desc')
          .setLabel('Nova descricao')
          .setStyle(TextInputStyle.Paragraph)
          .setValue(product.description.slice(0, 1500))
          .setRequired(true)
          .setMaxLength(1500)
      )
    );
    await interaction.showModal(modal);
    return true;
  }

  // ─── Imagem
  if (action === 'imagem') {
    const modal = new ModalBuilder()
      .setCustomId(`modal_edit_imagem:${productId}`)
      .setTitle('Editar Imagem');
    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('new_image')
          .setLabel('URL da imagem (deixe vazio para remover)')
          .setStyle(TextInputStyle.Short)
          .setValue(product.imageUrl || '')
          .setRequired(false)
      )
    );
    await interaction.showModal(modal);
    return true;
  }

  // ─── Tipo de Entrega
  if (action === 'entrega') {
    const current = product.deliveryType || 'auto';
    const newType = current === 'auto' ? 'manual' : 'auto';
    updateProduct(productId, { deliveryType: newType } as any);
    await interaction.update({
      content: `Tipo de entrega alterado para: **${newType}**`,
      embeds: [],
      components: [],
    });
    return true;
  }

  // ─── Adicionar Variacao
  if (action === 'add_var') {
    const modal = new ModalBuilder()
      .setCustomId(`modal_edit_addvar:${productId}`)
      .setTitle('Nova Variacao');
    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('var_name')
          .setLabel('Nome (ex: PLANO PRO — 2.000 credits)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('var_price')
          .setLabel('Preco em reais (ex: 12.00)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(10)
      ),
    );
    await interaction.showModal(modal);
    return true;
  }

  // ─── Republicar
  if (action === 'republicar') {
    if (product.variations.length === 0) {
      await interaction.update({ content: 'Adicione pelo menos 1 variacao.', embeds: [], components: [] });
      return true;
    }
    const { buildProductEmbed } = await import('./vendas.js');
    const { getConfig } = await import('../utils/store.js');
    const config = getConfig();
    const { embed, rows } = buildProductEmbed(product, config.footerText);
    await interaction.update({ content: 'Republicando...', embeds: [], components: [] });
    const msg = await interaction.channel.send({ embeds: [embed], components: rows });
    updateProduct(productId, { channelId: interaction.channelId, messageId: msg.id });
    return true;
  }

  return false;
}

// ─── Handler para modais de edicao ───────────────────────────────────────────

export async function handleEditModal(interaction: any): Promise<boolean> {
  if (!interaction.isModalSubmit()) return false;
  if (!interaction.customId.startsWith('modal_edit_')) return false;

  const parts = interaction.customId.split(':');
  const action = parts[0].replace('modal_edit_', '');
  const productId = parts[1];

  if (action === 'nome') {
    const newName = interaction.fields.getTextInputValue('new_name').trim();
    updateProduct(productId, { name: newName });
    await interaction.reply({ content: `Nome atualizado para: **${newName}**`, ephemeral: true });
    return true;
  }

  if (action === 'desc') {
    const newDesc = interaction.fields.getTextInputValue('new_desc').trim();
    updateProduct(productId, { description: newDesc });
    await interaction.reply({ content: `Descricao atualizada.`, ephemeral: true });
    return true;
  }

  if (action === 'imagem') {
    const newImage = interaction.fields.getTextInputValue('new_image').trim() || undefined;
    updateProduct(productId, { imageUrl: newImage });
    await interaction.reply({ content: newImage ? `Imagem atualizada.` : `Imagem removida.`, ephemeral: true });
    return true;
  }

  if (action === 'addvar') {
    const name = interaction.fields.getTextInputValue('var_name').trim();
    const priceStr = interaction.fields.getTextInputValue('var_price').trim().replace(',', '.');
    const price = parseFloat(priceStr);
    if (isNaN(price) || price <= 0) {
      await interaction.reply({ content: 'Preco invalido.', ephemeral: true });
      return true;
    }
    addVariation(productId, { name, price: Math.round(price * 100) });
    await interaction.reply({ content: `Variacao **${name}** (${formatBRL(Math.round(price * 100))}) adicionada.`, ephemeral: true });
    return true;
  }

  return false;
}
