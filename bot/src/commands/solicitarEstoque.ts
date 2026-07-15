/**
 * HOTH VENDAS — Painel de Solicitacao de Estoque
 * /solicitarestoque — posta painel fixo no canal
 */

import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} from 'discord.js';

export const solicitarEstoqueCommand = {
  data: new SlashCommandBuilder()
    .setName('solicitarestoque')
    .setDescription('Posta o painel de solicitacao de estoque neste canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const embed = new EmbedBuilder()
      .setColor(0x2b2d31)
      .setDescription(
        [
          '**Solicitar Produtos para Estoque**',
          '',
          'Deseja solicitar algum produto para o estoque da loja? Clique no botao abaixo e preencha o formulario.',
          '',
          '**Como funciona?**',
          'Ao clicar no botao, voce podera descrever o produto que gostaria de ver disponivel na loja. Sua solicitacao sera enviada para os administradores.',
          '',
          '**Atencao**',
          'Por favor, forneca detalhes claros sobre o produto desejado para facilitar a analise da equipe.',
        ].join('\n')
      )
      .setFooter({ text: `HOTH VENDAS #FORNECIMENTO • ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` });

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId('vendas_solicitar_estoque')
        .setLabel('Solicitar Produto')
        .setStyle(ButtonStyle.Success),
    );

    await interaction.reply({ embeds: [embed], components: [row] });
  },
};
