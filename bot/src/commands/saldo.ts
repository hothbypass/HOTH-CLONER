/**
 * HOTH VENDAS — Sistema de Saldo
 * /saldo — ver saldo atual
 * /recarga — painel de adicionar saldo neste canal
 * /addsaldo — admin adiciona saldo manualmente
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
} from 'discord.js';
import { getBalance, addBalance, formatBRL } from '../utils/store';

// ─── /saldo ─────────────────────────────────────────────────────────────────

export const saldoCommand = {
  data: new SlashCommandBuilder()
    .setName('saldo')
    .setDescription('Ver seu saldo atual'),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const balance = getBalance(interaction.user.id);
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x2b2d31)
          .setDescription(
            [
              `**Seu saldo**`,
              '',
              `**${formatBRL(balance)}**`,
              '',
              'Use /recarga para adicionar saldo.',
            ].join('\n')
          )
          .setFooter({ text: 'HOTH VENDAS | Saldo' }),
      ],
      ephemeral: true,
    });
  },
};

// ─── /recarga — painel público ──────────────────────────────────────────────

export const recargaCommand = {
  data: new SlashCommandBuilder()
    .setName('recarga')
    .setDescription('Painel de recarga de saldo'),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const recargaEmbed = new EmbedBuilder()
      .setColor(0x2b2d31)
      .setDescription(
        [
          '**Adicionar saldo**',
          '',
          'Compre creditos para usar nos seus proximos carrinhos.',
          '',
          '**Valores rapidos**',
          'Escolha um valor no menu abaixo para abrir sua recarga.',
          '',
          '**Limites**',
          'Minimo: R$ 5,00',
          'Maximo: R$ 500,00',
          '',
          'Ao continuar, sera aberto um carrinho proprio para gerar o pagamento da recarga.',
        ].join('\n')
      )
      .setFooter({ text: 'HOTH VENDAS | Recarga de saldo' });

    const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('vendas_recarga_select')
        .setPlaceholder('Selecione um valor para recarregar')
        .addOptions([
          { label: 'R$ 5,00', value: '500' },
          { label: 'R$ 10,00', value: '1000' },
          { label: 'R$ 20,00', value: '2000' },
          { label: 'R$ 50,00', value: '5000' },
          { label: 'R$ 100,00', value: '10000' },
          { label: 'R$ 200,00', value: '20000' },
          { label: 'R$ 500,00', value: '50000' },
        ])
    );

    const buttonRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId('vendas_recarga_custom')
        .setLabel('Valor personalizado')
        .setStyle(ButtonStyle.Secondary),
    );

    await interaction.reply({
      embeds: [recargaEmbed],
      components: [selectRow, buttonRow],
    });
  },
};

// ─── /addsaldo — admin ──────────────────────────────────────────────────────

export const addSaldoCommand = {
  data: new SlashCommandBuilder()
    .setName('addsaldo')
    .setDescription('Adiciona saldo a um usuario (admin)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption(opt =>
      opt.setName('usuario')
        .setDescription('Usuario que vai receber o saldo')
        .setRequired(true)
    )
    .addNumberOption(opt =>
      opt.setName('valor')
        .setDescription('Valor em reais (ex: 10.00)')
        .setRequired(true)
    ),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const user = interaction.options.getUser('usuario', true);
    const valor = interaction.options.getNumber('valor', true);
    const centavos = Math.round(valor * 100);

    const newBalance = addBalance(user.id, centavos);

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x10B981)
          .setDescription(
            [
              `Saldo adicionado com sucesso.`,
              '',
              `**Usuario:** ${user}`,
              `**Adicionado:** ${formatBRL(centavos)}`,
              `**Saldo atual:** ${formatBRL(newBalance)}`,
            ].join('\n')
          )
          .setFooter({ text: 'HOTH VENDAS | Admin' }),
      ],
      ephemeral: true,
    });
  },
};
