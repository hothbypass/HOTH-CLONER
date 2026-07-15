/**
 * HOTH CLONER — Sistema de Tickets v14
 * Painel com categorias, abertura, fechamento e logs.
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
  ChannelType,
  TextChannel,
  PermissionsBitField,
  CategoryChannel,
} from 'discord.js';
import { logger } from '../utils/logger';
import { ENV } from '../config/env';

// ─── In-memory ticket config (persiste enquanto o bot estiver online) ─────────
interface TicketConfig {
  categoryId: string;       // ID da categoria Discord onde tickets são criados
  logChannelId: string;     // Canal de logs de tickets (admin)
  staffRoleId: string;      // Cargo da equipe que vê os tickets
  categories: { id: string; name: string; description: string }[];
}

const ticketConfigs = new Map<string, TicketConfig>(); // guildId → config

function getTicketConfig(guildId: string): TicketConfig {
  if (!ticketConfigs.has(guildId)) {
    ticketConfigs.set(guildId, {
      categoryId: ENV.TICKET_CATEGORY_ID,
      logChannelId: ENV.TICKET_LOG_CHANNEL_ID,
      staffRoleId: ENV.STAFF_ROLE_ID,
      categories: [
        { id: 'relatar', name: 'Relatar Problema', description: 'preciso de suporte' },
        { id: 'comprar', name: 'Comprar via Ticket', description: 'quero comprar via ticket' },
        { id: 'entrega', name: 'Problema na Entrega', description: 'nao recebi meu produto' },
        { id: 'duvida', name: 'Duvida', description: 'tenho uma duvida sobre a loja' },
        { id: 'outro', name: 'Outro', description: 'assunto nao listado acima' },
      ],
    });
  }
  return ticketConfigs.get(guildId)!;
}

export const ticketCommand = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Sistema de tickets')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sub =>
      sub.setName('painel')
        .setDescription('Envia o painel de abertura de ticket neste canal')
    )
    .addSubcommand(sub =>
      sub.setName('config')
        .setDescription('Configura o sistema de tickets')
        .addChannelOption(opt =>
          opt.setName('categoria')
            .setDescription('Categoria Discord onde os tickets serao criados')
            .setRequired(false)
            .addChannelTypes(ChannelType.GuildCategory)
        )
        .addChannelOption(opt =>
          opt.setName('logs')
            .setDescription('Canal de logs de tickets')
            .setRequired(false)
            .addChannelTypes(ChannelType.GuildText)
        )
        .addRoleOption(opt =>
          opt.setName('staff')
            .setDescription('Cargo da equipe que tera acesso aos tickets')
            .setRequired(false)
        )
    )
    .addSubcommand(sub =>
      sub.setName('fechar')
        .setDescription('Fecha o ticket atual')
    )
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Adiciona um usuario ao ticket atual')
        .addUserOption(opt =>
          opt.setName('usuario')
            .setDescription('Usuario para adicionar')
            .setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub.setName('remove')
        .setDescription('Remove um usuario do ticket atual')
        .addUserOption(opt =>
          opt.setName('usuario')
            .setDescription('Usuario para remover')
            .setRequired(true)
        )
    ),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guildId!;
    const config = getTicketConfig(guildId);

    // ─── PAINEL ─────────────────────────────────────────────────────
    if (sub === 'painel') {
      const painelEmbed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setDescription(
          [
            '**Central de Atendimento | HOTH VENDAS**',
            '',
            'Apos solicitar um atendimento, aguarde um integrante da equipe responde-lo(a). O atendimento e realizado de forma privada, contudo, somente integrantes da equipe tera acesso ao atendimento.',
            '',
            '**Horario de atendimento:** 09:00 as 23:00',
          ].join('\n')
        )
        .setFooter({ text: `HOTH VENDAS | ${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` })
        .setImage('https://i.imgur.com/DXJ6dTa.jpeg')
        .setTimestamp();

      const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('ticket_open_select')
          .setPlaceholder('Clique aqui para ver as opcoes')
          .addOptions(
            config.categories.map(c => ({
              label: c.name.toUpperCase(),
              description: c.description,
              value: c.id,
            }))
          )
      );

      await interaction.reply({ embeds: [painelEmbed], components: [selectRow] });
    }

    // ─── CONFIG ─────────────────────────────────────────────────────
    else if (sub === 'config') {
      const cat = interaction.options.getChannel('categoria');
      const logs = interaction.options.getChannel('logs');
      const staff = interaction.options.getRole('staff');

      if (cat) config.categoryId = cat.id;
      if (logs) config.logChannelId = logs.id;
      if (staff) config.staffRoleId = staff.id;

      ticketConfigs.set(guildId, config);

      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2b2d31)
            .setTitle('Ticket — Configuracao')
            .addFields(
              { name: 'Categoria', value: config.categoryId ? `<#${config.categoryId}>` : 'Nao definida', inline: true },
              { name: 'Logs', value: config.logChannelId ? `<#${config.logChannelId}>` : 'Nao definido', inline: true },
              { name: 'Staff', value: config.staffRoleId ? `<@&${config.staffRoleId}>` : 'Nao definido', inline: true },
            ),
        ],
        ephemeral: true,
      });
    }

    // ─── FECHAR ─────────────────────────────────────────────────────
    else if (sub === 'fechar') {
      const channel = interaction.channel as TextChannel;
      if (!channel.name.match(/^(relatar|comprar|entrega|duvida|outro|fake)-/)) {
        await interaction.reply({ content: 'Este comando so pode ser usado dentro de um ticket.', ephemeral: true });
        return;
      }

      // Log antes de deletar
      if (config.logChannelId) {
        try {
          const logChannel = await interaction.guild!.channels.fetch(config.logChannelId) as TextChannel;
          await logChannel.send({
            embeds: [
              new EmbedBuilder()
                .setColor(0xEF4444)
                .setTitle('Ticket Fechado')
                .addFields(
                  { name: 'Canal', value: `#${channel.name}`, inline: true },
                  { name: 'Fechado por', value: `${interaction.user.tag}`, inline: true },
                )
                .setTimestamp(),
            ],
          });
        } catch {/* ignore */}
      }

      await interaction.reply({ content: 'Ticket sera fechado em 5 segundos...' });
      setTimeout(() => channel.delete().catch(() => {}), 5000);
    }

    // ─── ADD ────────────────────────────────────────────────────────
    else if (sub === 'add') {
      const user = interaction.options.getUser('usuario', true);
      const channel = interaction.channel as TextChannel;
      if (!channel.name.match(/^(relatar|comprar|entrega|duvida|outro|fake)-/)) {
        await interaction.reply({ content: 'Use este comando dentro de um ticket.', ephemeral: true });
        return;
      }
      await channel.permissionOverwrites.edit(user.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
      });
      await interaction.reply({ content: `${user} foi adicionado ao ticket.` });
    }

    // ─── REMOVE ─────────────────────────────────────────────────────
    else if (sub === 'remove') {
      const user = interaction.options.getUser('usuario', true);
      const channel = interaction.channel as TextChannel;
      if (!channel.name.match(/^(relatar|comprar|entrega|duvida|outro|fake)-/)) {
        await interaction.reply({ content: 'Use este comando dentro de um ticket.', ephemeral: true });
        return;
      }
      await channel.permissionOverwrites.delete(user.id);
      await interaction.reply({ content: `${user} foi removido do ticket.` });
    }
  },
};

// ─── Handler para o select menu de abertura ─────────────────────────────────

export async function handleTicketSelect(interaction: any): Promise<boolean> {
  if (!interaction.isStringSelectMenu()) return false;
  if (interaction.customId !== 'ticket_open_select') return false;

  const guildId = interaction.guildId!;
  const config = getTicketConfig(guildId);
  const categoryId = interaction.values[0];
  const categoryInfo = config.categories.find(c => c.id === categoryId);
  const userId = interaction.user.id;
  const userName = interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '');

  // Prefixo baseado na categoria do ticket
  const categoryPrefix = categoryId.slice(0, 7); // relatar, comprar, entrega, duvida, outro
  const ticketName = `${categoryPrefix}-${userName}-${Date.now().toString(36).slice(-4)}`;

  await interaction.deferReply({ ephemeral: true });

  try {
    const guild = interaction.guild!;

    // Permissões do canal
    const permissionOverwrites: any[] = [
      {
        id: guild.id, // @everyone
        deny: [PermissionsBitField.Flags.ViewChannel],
      },
      {
        id: userId, // quem abriu
        allow: [
          PermissionsBitField.Flags.ViewChannel,
          PermissionsBitField.Flags.SendMessages,
          PermissionsBitField.Flags.ReadMessageHistory,
          PermissionsBitField.Flags.AttachFiles,
        ],
      },
    ];

    // Staff role
    if (config.staffRoleId) {
      permissionOverwrites.push({
        id: config.staffRoleId,
        allow: [
          PermissionsBitField.Flags.ViewChannel,
          PermissionsBitField.Flags.SendMessages,
          PermissionsBitField.Flags.ReadMessageHistory,
          PermissionsBitField.Flags.ManageMessages,
        ],
      });
    }

    // Bot
    if (guild.members.me) {
      permissionOverwrites.push({
        id: guild.members.me.id,
        allow: [
          PermissionsBitField.Flags.ViewChannel,
          PermissionsBitField.Flags.SendMessages,
          PermissionsBitField.Flags.ManageChannels,
        ],
      });
    }

    const ticketChannel = await guild.channels.create({
      name: ticketName,
      type: ChannelType.GuildText,
      parent: config.categoryId || undefined,
      permissionOverwrites,
    });

    // Mensagem inicial no ticket
    const welcomeEmbed = new EmbedBuilder()
      .setColor(0x2b2d31)
      .setDescription(
        [
          `**Ticket aberto por** <@${userId}>`,
          '',
          `**Categoria:** ${categoryInfo?.name ?? categoryId}`,
          `**Descricao:** ${categoryInfo?.description ?? ''}`,
          '',
          '━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
          '',
          'Descreva seu problema abaixo. Um membro da equipe ira atende-lo em breve.',
          '',
          'Para fechar o ticket: `/ticket fechar`',
        ].join('\n')
      )
      .setFooter({ text: 'HOTH VENDAS | Ticket' })
      .setTimestamp();

    const closeRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId('ticket_close')
        .setLabel('Fechar Ticket')
        .setStyle(ButtonStyle.Danger),
    );

    await ticketChannel.send({
      content: `<@${userId}>${config.staffRoleId ? ` <@&${config.staffRoleId}>` : ''}`,
      embeds: [welcomeEmbed],
      components: [closeRow],
    });

    await interaction.editReply({
      content: `Ticket criado: <#${ticketChannel.id}>`,
    });

    // Log
    if (config.logChannelId) {
      try {
        const logChannel = await guild.channels.fetch(config.logChannelId) as TextChannel;
        await logChannel.send({
          embeds: [
            new EmbedBuilder()
              .setColor(0x5865F2)
              .setTitle('Ticket Aberto')
              .addFields(
                { name: 'Usuario', value: `<@${userId}> (${interaction.user.tag})`, inline: true },
                { name: 'Categoria', value: categoryInfo?.name ?? categoryId, inline: true },
                { name: 'Canal', value: `<#${ticketChannel.id}>`, inline: true },
              )
              .setTimestamp(),
          ],
        });
      } catch {/* ignore */}
    }

  } catch (err: any) {
    logger.error(`[TICKET] Erro ao criar ticket: ${err.message}`);
    await interaction.editReply({ content: `Erro ao criar ticket: ${err.message}` });
  }

  return true;
}

// ─── Handler para o botão fechar dentro do ticket ────────────────────────────

export async function handleTicketClose(interaction: any): Promise<boolean> {
  if (!interaction.isButton()) return false;
  if (interaction.customId !== 'ticket_close') return false;

  const channel = interaction.channel as TextChannel;
  const guildId = interaction.guildId!;
  const config = getTicketConfig(guildId);

  // Log
  if (config.logChannelId) {
    try {
      const logChannel = await interaction.guild!.channels.fetch(config.logChannelId) as TextChannel;
      await logChannel.send({
        embeds: [
          new EmbedBuilder()
            .setColor(0xEF4444)
            .setTitle('Ticket Fechado')
            .addFields(
              { name: 'Canal', value: `#${channel.name}`, inline: true },
              { name: 'Fechado por', value: `${interaction.user.tag}`, inline: true },
            )
            .setTimestamp(),
        ],
      });
    } catch {/* ignore */}
  }

  await interaction.reply({ content: 'Ticket sera fechado em 5 segundos...' });
  setTimeout(() => channel.delete().catch(() => {}), 5000);
  return true;
}
