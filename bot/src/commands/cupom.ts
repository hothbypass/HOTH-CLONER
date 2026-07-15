/**
 * HOTH VENDAS — Comando /cupom
 * Criar, listar e remover cupons de desconto.
 */

import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  PermissionFlagsBits,
} from 'discord.js';
import { createCoupon, getCoupons, deleteCoupon, formatBRL } from '../utils/store';

export const cupomCommand = {
  data: new SlashCommandBuilder()
    .setName('cupom')
    .setDescription('Gerencia cupons de desconto')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sub =>
      sub.setName('criar')
        .setDescription('Cria um novo cupom')
        .addStringOption(opt =>
          opt.setName('codigo')
            .setDescription('Codigo do cupom (ex: DESCONTO10)')
            .setRequired(true)
        )
        .addIntegerOption(opt =>
          opt.setName('desconto')
            .setDescription('Desconto em % (ex: 10 = 10%)')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(100)
        )
        .addIntegerOption(opt =>
          opt.setName('usos')
            .setDescription('Maximo de usos (0 = ilimitado)')
            .setRequired(false)
        )
        .addStringOption(opt =>
          opt.setName('produto_id')
            .setDescription('ID do produto (vazio = vale pra todos)')
            .setRequired(false)
            .setAutocomplete(true)
        )
    )
    .addSubcommand(sub =>
      sub.setName('listar')
        .setDescription('Lista todos os cupons ativos')
    )
    .addSubcommand(sub =>
      sub.setName('remover')
        .setDescription('Remove um cupom')
        .addStringOption(opt =>
          opt.setName('codigo')
            .setDescription('Codigo do cupom')
            .setRequired(true)
        )
    ),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const sub = interaction.options.getSubcommand();

    if (sub === 'criar') {
      const code = interaction.options.getString('codigo', true).toUpperCase();
      const discount = interaction.options.getInteger('desconto', true);
      const maxUses = interaction.options.getInteger('usos') ?? 0;
      const productId = interaction.options.getString('produto_id') || undefined;

      const coupon = createCoupon({
        code,
        discount,
        maxUses,
        productId,
        createdBy: interaction.user.id,
      });

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x10B981)
            .setDescription(
              [
                `**Cupom criado**`,
                '',
                `**Codigo:** \`${coupon.code}\``,
                `**Desconto:** ${coupon.discount}%`,
                `**Usos max:** ${coupon.maxUses === 0 ? 'Ilimitado' : coupon.maxUses}`,
                `**Produto:** ${coupon.productId || 'Todos'}`,
              ].join('\n')
            ),
        ],
        ephemeral: true,
      });
    }

    else if (sub === 'listar') {
      const coupons = getCoupons();
      if (coupons.length === 0) {
        await interaction.reply({ content: 'Nenhum cupom ativo.', ephemeral: true });
        return;
      }

      const lines = coupons.map(c =>
        `\`${c.code}\` — ${c.discount}% | Usos: ${c.usedCount}/${c.maxUses || '∞'} | Produto: ${c.productId || 'Todos'}`
      );

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2b2d31)
            .setTitle('Cupons Ativos')
            .setDescription(lines.join('\n')),
        ],
        ephemeral: true,
      });
    }

    else if (sub === 'remover') {
      const code = interaction.options.getString('codigo', true);
      const ok = deleteCoupon(code);
      await interaction.reply({
        content: ok ? `Cupom \`${code.toUpperCase()}\` removido.` : `Cupom nao encontrado.`,
        ephemeral: true,
      });
    }
  },
};
