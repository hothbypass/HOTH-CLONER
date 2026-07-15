/**
 * HOTH VENDAS — Comando /estatisticas
 * Estatísticas detalhadas de vendas.
 */

import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  PermissionFlagsBits,
} from 'discord.js';
import { getDetailedStats, formatBRL } from '../utils/store';

export const estatisticasCommand = {
  data: new SlashCommandBuilder()
    .setName('estatisticas')
    .setDescription('Estatisticas detalhadas de vendas')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const stats = getDetailedStats();

    const topProductLines = stats.topProducts.length > 0
      ? stats.topProducts.map((p, i) => `${i + 1}. **${p.name}** — ${p.count} vendas — ${formatBRL(p.revenue)}`).join('\n')
      : 'Nenhuma venda registrada';

    const topBuyerLines = stats.topBuyers.length > 0
      ? stats.topBuyers.map((b, i) => `${i + 1}. **${b.tag}** — ${b.count} compras — ${formatBRL(b.spent)}`).join('\n')
      : 'Nenhum comprador';

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x2b2d31)
          .setDescription(
            [
              '**Estatisticas — HOTH VENDAS**',
              '',
              '**Hoje**',
              `Vendas: **${stats.todaySales}** | Receita: **${formatBRL(stats.todayRevenue)}**`,
              '',
              '**Ultimos 7 dias**',
              `Vendas: **${stats.weekSales}** | Receita: **${formatBRL(stats.weekRevenue)}**`,
              '',
              '**Total (geral)**',
              `Vendas: **${stats.totalSales}** | Receita: **${formatBRL(stats.totalRevenue)}**`,
              '',
              '**Top Produtos**',
              topProductLines,
              '',
              '**Top Compradores**',
              topBuyerLines,
            ].join('\n')
          )
          .setFooter({ text: 'HOTH VENDAS | Estatisticas' })
          .setTimestamp(),
      ],
      ephemeral: true,
    });
  },
};
