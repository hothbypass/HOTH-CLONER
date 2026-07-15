/**
 * HOTH VENDAS — Comando /vendas
 * Gerencia produtos, estoque e vendas 100% pelo Discord.
 */

import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
} from 'discord.js';
import { logger } from '../utils/logger';
import {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  addVariation,
  addStock,
  getConfig,
  updateConfig,
  getSalesStats,
  formatBRL,
  type Product,
} from '../utils/store';

// ─── Individual slash commands (each subcommand as its own /command) ──────────

export const relatorioCmd = {
  data: new SlashCommandBuilder()
    .setName('relatorio')
    .setDescription('Relatorio de vendas')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
};

export const publicarCmd = {
  data: new SlashCommandBuilder()
    .setName('publicar')
    .setDescription('Publica um produto neste canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(opt =>
      opt.setName('produto_id')
        .setDescription('ID do produto')
        .setRequired(true)
        .setAutocomplete(true)
    ),
};

export const criarCmd = {
  data: new SlashCommandBuilder()
    .setName('criar')
    .setDescription('Cria um novo produto')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
};

export const estoqueCmd = {
  data: new SlashCommandBuilder()
    .setName('estoque')
    .setDescription('Adiciona estoque a uma variacao')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(opt =>
      opt.setName('produto_id')
        .setDescription('ID do produto')
        .setRequired(true)
        .setAutocomplete(true)
    )
    .addStringOption(opt =>
      opt.setName('variacao_id')
        .setDescription('ID da variacao')
        .setRequired(true)
        .setAutocomplete(true)
    ),
};

export const variacaoCmd = {
  data: new SlashCommandBuilder()
    .setName('variacao')
    .setDescription('Adiciona variacao a um produto')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(opt =>
      opt.setName('produto_id')
        .setDescription('ID do produto')
        .setRequired(true)
        .setAutocomplete(true)
    )
    .addStringOption(opt =>
      opt.setName('nome')
        .setDescription('Nome da variacao (ex: 1 Mes, 3 Meses)')
        .setRequired(true)
    )
    .addNumberOption(opt =>
      opt.setName('preco')
        .setDescription('Preco em reais (ex: 1.50)')
        .setRequired(true)
    ),
};

export const feedbackCmd = {
  data: new SlashCommandBuilder()
    .setName('feedback')
    .setDescription('Envia painel Real ou Fake neste canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
};

export const termosCmd = {
  data: new SlashCommandBuilder()
    .setName('termos')
    .setDescription('Envia painel de termos de uso neste canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
};

export const sorteioCmd = {
  data: new SlashCommandBuilder()
    .setName('sorteio')
    .setDescription('Cria um sorteio neste canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(opt =>
      opt.setName('premio')
        .setDescription('O que sera sorteado')
        .setRequired(true)
    )
    .addIntegerOption(opt =>
      opt.setName('duracao')
        .setDescription('Duracao em dias')
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(30)
    )
    .addIntegerOption(opt =>
      opt.setName('vencedores')
        .setDescription('Numero de vencedores (padrao: 1)')
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(10)
    ),
};

export const listarCmd = {
  data: new SlashCommandBuilder()
    .setName('produtos')
    .setDescription('Lista todos os produtos e estoque')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
};

export const removerCmd = {
  data: new SlashCommandBuilder()
    .setName('remover-produto')
    .setDescription('Remove um produto')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(opt =>
      opt.setName('produto_id')
        .setDescription('ID do produto')
        .setRequired(true)
        .setAutocomplete(true)
    ),
};

/** Maps command name to the sub handler inside vendasCommand.execute */
export const VENDAS_COMMAND_MAP: Record<string, string> = {
  'relatorio': 'relatorio',
  'publicar': 'publicar',
  'criar': 'criar',
  'estoque': 'estoque',
  'variacao': 'variacao',
  'feedback': 'feedback',
  'termos': 'termos',
  'sorteio': 'sorteio',
  'produtos': 'listar',
  'remover-produto': 'remover',
};

export const ALL_VENDAS_COMMANDS = [
  relatorioCmd, publicarCmd, criarCmd, estoqueCmd, variacaoCmd,
  feedbackCmd, termosCmd, sorteioCmd, listarCmd, removerCmd,
];

export const vendasCommand = {
  data: new SlashCommandBuilder()
    .setName('vendas')
    .setDescription('Sistema de vendas HOTH VENDAS')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sub =>
      sub.setName('setup')
        .setDescription('Configura o canal de vendas')
        .addChannelOption(opt =>
          opt.setName('canal')
            .setDescription('Canal onde os produtos serao exibidos')
            .setRequired(true)
            .addChannelTypes(ChannelType.GuildText)
        )
    )
    .addSubcommand(sub =>
      sub.setName('config')
        .setDescription('Configura o sistema de vendas')
        .addChannelOption(opt =>
          opt.setName('log_vendas')
            .setDescription('Canal de log de vendas (admin)')
            .setRequired(false)
            .addChannelTypes(ChannelType.GuildText)
        )
        .addRoleOption(opt =>
          opt.setName('cargo_comprador')
            .setDescription('Cargo dado ao comprador apos a compra')
            .setRequired(false)
        )
        .addStringOption(opt =>
          opt.setName('footer')
            .setDescription('Texto do footer nos embeds')
            .setRequired(false)
        )
    )
    .addSubcommand(sub =>
      sub.setName('criar')
        .setDescription('Cria um novo produto (abre formulario)')
    )
    .addSubcommand(sub =>
      sub.setName('variacao')
        .setDescription('Adiciona variacao a um produto')
        .addStringOption(opt =>
          opt.setName('produto_id')
            .setDescription('ID do produto')
            .setRequired(true)
            .setAutocomplete(true)
        )
        .addStringOption(opt =>
          opt.setName('nome')
            .setDescription('Nome da variacao (ex: 1 Mes, 3 Meses)')
            .setRequired(true)
        )
        .addNumberOption(opt =>
          opt.setName('preco')
            .setDescription('Preco em reais (ex: 1.50)')
            .setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub.setName('estoque')
        .setDescription('Adiciona estoque (links/codigos) a uma variacao')
        .addStringOption(opt =>
          opt.setName('produto_id')
            .setDescription('ID do produto')
            .setRequired(true)
            .setAutocomplete(true)
        )
        .addStringOption(opt =>
          opt.setName('variacao_id')
            .setDescription('ID da variacao')
            .setRequired(true)
            .setAutocomplete(true)
        )
    )
    .addSubcommand(sub =>
      sub.setName('publicar')
        .setDescription('Publica o embed de um produto no canal de vendas')
        .addStringOption(opt =>
          opt.setName('produto_id')
            .setDescription('ID do produto')
            .setRequired(true)
            .setAutocomplete(true)
        )
    )
    .addSubcommand(sub =>
      sub.setName('listar')
        .setDescription('Lista todos os produtos e estoque')
    )
    .addSubcommand(sub =>
      sub.setName('feedback')
        .setDescription('Envia o painel de confirmacao Real ou Fake neste canal')
    )
    .addSubcommand(sub =>
      sub.setName('termos')
        .setDescription('Envia o painel de Termos de Uso neste canal')
    )
    .addSubcommand(sub =>
      sub.setName('sorteio')
        .setDescription('Cria um sorteio neste canal')
        .addStringOption(opt =>
          opt.setName('premio')
            .setDescription('O que sera sorteado (ex: 15R de saldo, Nitro)')
            .setRequired(true)
        )
        .addIntegerOption(opt =>
          opt.setName('duracao')
            .setDescription('Duracao em dias')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(30)
        )
        .addIntegerOption(opt =>
          opt.setName('vencedores')
            .setDescription('Numero de vencedores (padrao: 1)')
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(10)
        )
    )
    .addSubcommand(sub =>
      sub.setName('remover')
        .setDescription('Remove um produto')
        .addStringOption(opt =>
          opt.setName('produto_id')
            .setDescription('ID do produto')
            .setRequired(true)
            .setAutocomplete(true)
        )
    )
    .addSubcommand(sub =>
      sub.setName('relatorio')
        .setDescription('Relatorio de vendas')
    ),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const sub = interaction.options.getSubcommand();

    // ─── SETUP ──────────────────────────────────────────────────────
    if (sub === 'setup') {
      const channel = interaction.options.getChannel('canal', true);
      updateConfig({ salesChannelId: channel.id });
      await interaction.reply({
        content: `Canal de vendas configurado: ${channel}`,
        ephemeral: true,
      });
    }

    // ─── CONFIG ─────────────────────────────────────────────────────
    else if (sub === 'config') {
      const logChannel = interaction.options.getChannel('log_vendas');
      const role = interaction.options.getRole('cargo_comprador');
      const footer = interaction.options.getString('footer');

      const updates: Record<string, string> = {};
      if (logChannel) updates.salesLogChannelId = logChannel.id;
      if (role) updates.buyerRoleId = role.id;
      if (footer) updates.footerText = footer;

      if (Object.keys(updates).length === 0) {
        const cfg = getConfig();
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setTitle('HOTH VENDAS — Configuracao Atual')
              .setColor(0x5865F2)
              .addFields(
                { name: 'Canal de vendas', value: cfg.salesChannelId ? `<#${cfg.salesChannelId}>` : 'Nao configurado', inline: true },
                { name: 'Log de vendas', value: cfg.salesLogChannelId ? `<#${cfg.salesLogChannelId}>` : 'Nao configurado', inline: true },
                { name: 'Cargo comprador', value: cfg.buyerRoleId ? `<@&${cfg.buyerRoleId}>` : 'Nenhum', inline: true },
                { name: 'Footer', value: cfg.footerText || 'HOTH VENDAS', inline: false },
              ),
          ],
          ephemeral: true,
        });
        return;
      }

      updateConfig(updates);
      await interaction.reply({ content: 'Configuracao atualizada.', ephemeral: true });
    }

    // ─── CRIAR PRODUTO ──────────────────────────────────────────────
    else if (sub === 'criar') {
      const modal = new ModalBuilder()
        .setCustomId('modal_vendas_criar_produto')
        .setTitle('HOTH VENDAS — Criar Produto');

      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(
          new TextInputBuilder()
            .setCustomId('product_name')
            .setLabel('Nome do produto')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Ex: Canva Pro, Nitro, Membros Discord')
            .setRequired(true)
            .setMaxLength(100)
        ),
        new ActionRowBuilder<TextInputBuilder>().addComponents(
          new TextInputBuilder()
            .setCustomId('product_description')
            .setLabel('Descricao completa')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('Descreva o produto, beneficios, regras...')
            .setRequired(true)
            .setMaxLength(1500)
        ),
        new ActionRowBuilder<TextInputBuilder>().addComponents(
          new TextInputBuilder()
            .setCustomId('product_price')
            .setLabel('Preco em reais (ex: 1.50)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('1.50')
            .setRequired(true)
            .setMaxLength(10)
        ),
        new ActionRowBuilder<TextInputBuilder>().addComponents(
          new TextInputBuilder()
            .setCustomId('product_image')
            .setLabel('URL da imagem (opcional)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('https://...')
            .setRequired(false)
        ),
      );

      await interaction.showModal(modal);
    }

    // ─── VARIACAO ───────────────────────────────────────────────────
    else if (sub === 'variacao') {
      const productId = interaction.options.getString('produto_id', true);
      const name = interaction.options.getString('nome', true);
      const price = interaction.options.getNumber('preco', true);

      const product = getProductById(productId);
      if (!product) {
        await interaction.reply({ content: `Produto \`${productId}\` nao encontrado.`, ephemeral: true });
        return;
      }

      const variation = addVariation(productId, { name, price: Math.round(price * 100) });
      if (!variation) {
        await interaction.reply({ content: 'Erro ao criar variacao.', ephemeral: true });
        return;
      }

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setTitle('Variacao Criada')
            .setColor(0x10B981)
            .addFields(
              { name: 'Produto', value: product.name, inline: true },
              { name: 'Variacao', value: variation.name, inline: true },
              { name: 'Preco', value: formatBRL(variation.price), inline: true },
              { name: 'ID da variacao', value: `\`${variation.id}\``, inline: true },
            )
            .setDescription('Use `/vendas estoque` para adicionar itens de entrega a esta variacao.'),
        ],
        ephemeral: true,
      });
    }

    // ─── ESTOQUE (abre modal) ───────────────────────────────────────
    else if (sub === 'estoque') {
      const productId = interaction.options.getString('produto_id', true);
      const variationId = interaction.options.getString('variacao_id', true);

      const product = getProductById(productId);
      if (!product) {
        await interaction.reply({ content: `Produto \`${productId}\` nao encontrado.`, ephemeral: true });
        return;
      }
      const variation = product.variations.find(v => v.id === variationId);
      if (!variation) {
        await interaction.reply({ content: `Variacao \`${variationId}\` nao encontrada.`, ephemeral: true });
        return;
      }

      const modal = new ModalBuilder()
        .setCustomId(`modal_vendas_estoque:${productId}:${variationId}`)
        .setTitle(`Estoque — ${product.name} (${variation.name})`);

      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(
          new TextInputBuilder()
            .setCustomId('stock_items')
            .setLabel('Itens (1 por linha)')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('link1.com/abc\nlink2.com/def\nemail:senha\n...')
            .setRequired(true)
            .setMaxLength(4000)
        ),
      );

      await interaction.showModal(modal);
    }

    // ─── PUBLICAR ───────────────────────────────────────────────────
    else if (sub === 'publicar') {
      const productId = interaction.options.getString('produto_id', true);
      const product = getProductById(productId);
      if (!product) {
        await interaction.reply({ content: `Produto \`${productId}\` nao encontrado.`, ephemeral: true });
        return;
      }
      if (product.variations.length === 0) {
        await interaction.reply({ content: 'Adicione pelo menos 1 variacao antes de publicar.', ephemeral: true });
        return;
      }

      const config = getConfig();
      const { embed, rows } = buildProductEmbed(product, config.footerText);

      const msg = await interaction.reply({ embeds: [embed], components: rows, fetchReply: true });
      updateProduct(productId, { channelId: interaction.channelId, messageId: msg.id });
    }

    // ─── LISTAR ─────────────────────────────────────────────────────
    else if (sub === 'listar') {
      const products = getAllProducts();
      if (products.length === 0) {
        await interaction.reply({ content: 'Nenhum produto cadastrado. Use `/vendas criar`', ephemeral: true });
        return;
      }

      const lines = products.map(p => {
        const totalStock = p.variations.reduce((acc, v) => acc + v.stock.length, 0);
        const stockDisplay = totalStock >= 5 ? '∞' : String(totalStock);
        const statusTag = p.active ? '' : ' [DESATIVADO]';
        const varText = p.variations.map(v => {
          const vStock = v.stock.length >= 5 ? '∞' : String(v.stock.length);
          return `  └ ${v.name}: ${formatBRL(v.price)} (${vStock})`;
        }).join('\n');
        return `**${p.name}**${statusTag} — ID: \`${p.id}\` — Estoque: ${stockDisplay}\n${varText || '  └ Sem variacoes'}`;
      });

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setTitle('HOTH VENDAS — Produtos')
            .setDescription(lines.join('\n\n'))
            .setColor(0x5865F2)
            .setFooter({ text: `${products.length} produto(s) ativos` }),
        ],
        ephemeral: true,
      });
    }

    // ─── FEEDBACK (Real ou Fake) ───────────────────────────────────
    else if (sub === 'feedback') {
      const feedbackEmbed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setDescription(
          [
            '## REAL OU FAKE?',
            '',
            'Para confirmar que somos **confiaveis**, que entregamos nossos produtos com qualidade, damos suporte e garantia, aperte no botao **REAL**.',
            '',
            'Caso clique no botao **FAKE**, voce tera **5 minutos** para abrir ticket e nos informar o motivo. Caso contrario, sera **banido permanentemente** da HOTH VENDAS.',
            '',
            '**Real:** `0` | **Fake:** `0`',
          ].join('\n')
        )
        .setFooter({ text: 'HOTH VENDAS' })
        .setTimestamp();

      const feedbackRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId('vendas_feedback_real')
          .setLabel('Real')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('vendas_feedback_fake')
          .setLabel('Fake')
          .setStyle(ButtonStyle.Danger),
      );

      await interaction.reply({ content: '||@here||', embeds: [feedbackEmbed], components: [feedbackRow] });
    }

    // ─── TERMOS ─────────────────────────────────────────────────────
    else if (sub === 'termos') {
      const termosEmbed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setDescription(
          [
            '## Termos de Uso',
            '',
            '**1. Entrega dos Produtos**',
            '- Apos o pagamento, abra um **ticket** para solicitar a ativacao/entrega.',
            '- O cliente deve abrir ticket em ate **24 horas** apos a compra; caso contrario, **perdera o direito ao recebimento**.',
            '- Prazo maximo de entrega: **48 horas** apos abertura do ticket.',
            '',
            '**2. Qualidade e Garantia**',
            '- Todos os produtos sao **testados antes de serem colocados em estoque**.',
            '- Caso o produto possua garantia, ela sera informada na **descricao do produto**.',
            '- Produtos sem informacao de garantia **nao possuem garantia**.',
            '- Nao realizamos reembolso por **mau uso, arrependimento ou desistencia**.',
            '',
            '**3. Uso e Responsabilidade**',
            '- Caso o cliente danifique o produto por uso incorreto, **nao havera troca**.',
            '- **Nao nos responsabilizamos** apos a entrega do produto.',
            '- Nao nos responsabilizamos por desativacao, banimento ou bloqueio de contas.',
            '- Trocas so serao realizadas mediante **video gravado desde o inicio**.',
            '',
            '**4. Prazos e Suporte**',
            '- Problemas na entrega: ate **24 horas** para abrir ticket.',
            '- Proibido mencionar equipe indevidamente no ticket — resultara em **mute**.',
            '- Suporte exclusivo para questoes do **produto adquirido**.',
            '',
            '**5. Aceite dos Termos**',
            '- Ao comprar, o cliente concorda **integralmente** com estes termos.',
            '- A compra confirma que **leu, entendeu e aceitou** todas as regras.',
          ].join('\n')
        )
        .setFooter({ text: 'HOTH VENDAS' })
        .setTimestamp();

      await interaction.reply({ embeds: [termosEmbed] });
    }

    // ─── SORTEIO ────────────────────────────────────────────────────
    else if (sub === 'sorteio') {
      const premio = interaction.options.getString('premio', true);
      const duracao = interaction.options.getInteger('duracao', true);
      const vencedores = interaction.options.getInteger('vencedores') ?? 1;

      const endDate = new Date(Date.now() + duracao * 24 * 60 * 60 * 1000);
      const endTimestamp = Math.floor(endDate.getTime() / 1000);

      const sorteioId = `sorteio_${Date.now()}`;

      const sorteioEmbed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setDescription(
          [
            `## SORTEIO DE ${premio.toUpperCase()}`,
            '',
            '> Apenas clientes podem participar.',
            '',
            `Finaliza`,
            `<t:${endTimestamp}:R>`,
            '',
            `Vencedores ‎ ‎ ‎ ‎ Participantes`,
            `\`${vencedores}x\` ‎ ‎ ‎ ‎ ‎ ‎ ‎ ‎ \`0x\``,
            '',
          ].join('\n')
        )
        .setFooter({ text: `HOTH VENDAS • Encerra ${endDate.toLocaleDateString('pt-BR')} as ${endDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` })
        .setTimestamp();

      const sorteioRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`vendas_sorteio_participar:${sorteioId}:${vencedores}:${endTimestamp}`)
          .setLabel('Participar')
          .setStyle(ButtonStyle.Success),
      );

      await interaction.reply({ embeds: [sorteioEmbed], components: [sorteioRow] });
    }

    // ─── REMOVER ────────────────────────────────────────────────────
    else if (sub === 'remover') {
      const productId = interaction.options.getString('produto_id', true);
      const product = getProductById(productId);
      if (!product) {
        await interaction.reply({ content: `Produto \`${productId}\` nao encontrado.`, ephemeral: true });
        return;
      }
      deleteProduct(productId);
      await interaction.reply({
        content: `Produto **${product.name}** removido.`,
        ephemeral: true,
      });
    }

    // ─── RELATORIO ──────────────────────────────────────────────────
    else if (sub === 'relatorio') {
      const stats = getSalesStats();
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setTitle('HOTH VENDAS — Relatorio')
            .setColor(0x10B981)
            .addFields(
              { name: 'Vendas Hoje', value: `${stats.today}`, inline: true },
              { name: 'Receita Hoje', value: formatBRL(stats.revenueToday), inline: true },
              { name: 'Vendas Total', value: `${stats.total}`, inline: true },
              { name: 'Receita Total', value: formatBRL(stats.revenue), inline: true },
            )
            .setTimestamp(),
        ],
        ephemeral: true,
      });
    }
  },
};

// ─── Build Product Embed ──────────────────────────────────────────────────────

export function buildProductEmbed(product: Product, footerText: string): { embed: EmbedBuilder; rows: ActionRowBuilder<any>[]; row: ActionRowBuilder<any> } {
  const hasMultipleVariations = product.variations.length > 1;
  const totalStock = product.variations.reduce((acc, v) => acc + v.stock.length, 0);

  // Preço mínimo
  const minPrice = Math.min(...product.variations.map(v => v.price));

  // Status de estoque
  const stockStatus = totalStock === 0
    ? '`ESGOTADO`'
    : totalStock >= 5 ? '`DISPONIVEL`' : `\`${totalStock} RESTANTES\``;

  const descLines: string[] = [];

  // Titulo do produto
  descLines.push(`## ${product.name}`);
  descLines.push('');

  // Descrição
  descLines.push(product.description);
  descLines.push('');

  // Separador
  descLines.push('');

  // Preço e estoque
  if (hasMultipleVariations) {
    descLines.push(`**Preco:** A partir de **${formatBRL(minPrice)}**`);
    descLines.push(`**Estoque:** ${stockStatus}`);
    descLines.push('');
    descLines.push('Selecione abaixo o plano desejado.');
  } else {
    descLines.push(`**Preco:** ${formatBRL(minPrice)}`);
    descLines.push(`**Estoque:** ${stockStatus}`);
  }

  // Aviso de entrega manual
  if (product.deliveryType === 'manual') {
    descLines.push('');
    descLines.push('> Apos o pagamento, abra um **ticket** para solicitar a ativacao.');
  }

  const embed = new EmbedBuilder()
    .setColor(0x2b2d31)
    .setDescription(descLines.join('\n'))
    .setFooter({ text: `${footerText} • ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` });

  if (product.imageUrl) embed.setImage(product.imageUrl);

  let rows: ActionRowBuilder<any>[];

  if (hasMultipleVariations) {
    const select = new StringSelectMenuBuilder()
      .setCustomId(`vendas_select_var:${product.id}`)
      .setPlaceholder('Clique aqui para ver as opcoes')
      .addOptions(
        product.variations.map(v => ({
          label: v.name.toUpperCase(),
          description: `Preco: ${formatBRL(v.price)} | Estoque: ${v.stock.length >= 5 ? '∞' : v.stock.length === 0 ? 'Esgotado' : v.stock.length}`,
          value: `${product.id}:${v.id}`,
        }))
      );
    const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
    const btnRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`vendas_pedir_estoque:${product.id}`)
        .setLabel('Pedir Estoque')
        .setStyle(ButtonStyle.Secondary),
    );
    rows = [selectRow, btnRow];
  } else {
    const variation = product.variations[0];
    const btnRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`vendas_buy:${product.id}:${variation.id}`)
        .setLabel(`Comprar • ${formatBRL(variation.price)}`)
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`vendas_pedir_estoque:${product.id}`)
        .setLabel('Pedir Estoque')
        .setStyle(ButtonStyle.Secondary),
    );
    rows = [btnRow];
  }

  return { embed, rows, row: rows[0] };
}
