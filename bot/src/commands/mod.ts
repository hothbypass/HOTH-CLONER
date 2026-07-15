/**
 * HOTH — Comandos de Moderacao e Administracao
 * /ban, /kick, /mute, /unmute, /clear, /lock, /unlock, /slowmode, /say, /embed
 */

import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  PermissionFlagsBits,
  TextChannel,
  GuildMember,
  ChannelType,
} from 'discord.js';

// ─── /ban ────────────────────────────────────────────────────────────────────

export const banCommand = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Bane um usuario do servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(opt => opt.setName('usuario').setDescription('Usuario para banir').setRequired(true))
    .addStringOption(opt => opt.setName('motivo').setDescription('Motivo do ban').setRequired(false))
    .addIntegerOption(opt => opt.setName('dias').setDescription('Dias de mensagens para apagar (0-7)').setRequired(false).setMinValue(0).setMaxValue(7)),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const user = interaction.options.getUser('usuario', true);
    const reason = interaction.options.getString('motivo') || 'Sem motivo informado';
    const days = interaction.options.getInteger('dias') ?? 0;

    try {
      await interaction.guild!.members.ban(user.id, { reason, deleteMessageDays: days });
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xEF4444).setDescription(`**${user.tag}** foi banido.\n**Motivo:** ${reason}`)],
      });
    } catch (err: any) {
      await interaction.reply({ content: `Erro ao banir: ${err.message}`, ephemeral: true });
    }
  },
};

// ─── /kick ───────────────────────────────────────────────────────────────────

export const kickCommand = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulsa um usuario do servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(opt => opt.setName('usuario').setDescription('Usuario para expulsar').setRequired(true))
    .addStringOption(opt => opt.setName('motivo').setDescription('Motivo').setRequired(false)),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const user = interaction.options.getUser('usuario', true);
    const reason = interaction.options.getString('motivo') || 'Sem motivo informado';

    try {
      const member = await interaction.guild!.members.fetch(user.id);
      await member.kick(reason);
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xF59E0B).setDescription(`**${user.tag}** foi expulso.\n**Motivo:** ${reason}`)],
      });
    } catch (err: any) {
      await interaction.reply({ content: `Erro ao expulsar: ${err.message}`, ephemeral: true });
    }
  },
};

// ─── /mute ───────────────────────────────────────────────────────────────────

export const muteCommand = {
  data: new SlashCommandBuilder()
    .setName('mute')
    .setDescription('Silencia um usuario (timeout)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(opt => opt.setName('usuario').setDescription('Usuario para silenciar').setRequired(true))
    .addIntegerOption(opt => opt.setName('minutos').setDescription('Duracao em minutos').setRequired(true).setMinValue(1).setMaxValue(40320))
    .addStringOption(opt => opt.setName('motivo').setDescription('Motivo').setRequired(false)),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const user = interaction.options.getUser('usuario', true);
    const minutes = interaction.options.getInteger('minutos', true);
    const reason = interaction.options.getString('motivo') || 'Sem motivo';

    try {
      const member = await interaction.guild!.members.fetch(user.id);
      await member.timeout(minutes * 60 * 1000, reason);
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0xF59E0B).setDescription(`**${user.tag}** foi silenciado por **${minutes} minutos**.\n**Motivo:** ${reason}`)],
      });
    } catch (err: any) {
      await interaction.reply({ content: `Erro: ${err.message}`, ephemeral: true });
    }
  },
};

// ─── /unmute ─────────────────────────────────────────────────────────────────

export const unmuteCommand = {
  data: new SlashCommandBuilder()
    .setName('unmute')
    .setDescription('Remove o silenciamento de um usuario')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(opt => opt.setName('usuario').setDescription('Usuario').setRequired(true)),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const user = interaction.options.getUser('usuario', true);
    try {
      const member = await interaction.guild!.members.fetch(user.id);
      await member.timeout(null);
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0x10B981).setDescription(`**${user.tag}** foi desmutado.`)],
      });
    } catch (err: any) {
      await interaction.reply({ content: `Erro: ${err.message}`, ephemeral: true });
    }
  },
};

// ─── /clear ──────────────────────────────────────────────────────────────────

export const clearCommand = {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Apaga mensagens do canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(opt => opt.setName('quantidade').setDescription('Quantidade (1-100)').setRequired(true).setMinValue(1).setMaxValue(100))
    .addUserOption(opt => opt.setName('usuario').setDescription('Filtrar por usuario (opcional)').setRequired(false)),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const amount = interaction.options.getInteger('quantidade', true);
    const targetUser = interaction.options.getUser('usuario');
    const channel = interaction.channel as TextChannel;

    await interaction.deferReply({ ephemeral: true });

    try {
      let messages = await channel.messages.fetch({ limit: 100 });

      if (targetUser) {
        messages = messages.filter(m => m.author.id === targetUser.id) as any;
      }

      const toDelete = [...messages.values()].slice(0, amount);
      const deleted = await channel.bulkDelete(toDelete, true);

      await interaction.editReply({ content: `**${deleted.size}** mensagens apagadas.` });
    } catch (err: any) {
      await interaction.editReply({ content: `Erro: ${err.message}` });
    }
  },
};

// ─── /lock ───────────────────────────────────────────────────────────────────

export const lockCommand = {
  data: new SlashCommandBuilder()
    .setName('lock')
    .setDescription('Tranca o canal (ninguem pode enviar mensagens)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const channel = interaction.channel as TextChannel;
    await channel.permissionOverwrites.edit(interaction.guild!.id, { SendMessages: false });
    await interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x2b2d31).setDescription(`Canal trancado. Ninguem pode enviar mensagens.`)],
    });
  },
};

// ─── /unlock ─────────────────────────────────────────────────────────────────

export const unlockCommand = {
  data: new SlashCommandBuilder()
    .setName('unlock')
    .setDescription('Destranca o canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const channel = interaction.channel as TextChannel;
    await channel.permissionOverwrites.edit(interaction.guild!.id, { SendMessages: null });
    await interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x10B981).setDescription(`Canal destrancado.`)],
    });
  },
};

// ─── /slowmode ───────────────────────────────────────────────────────────────

export const slowmodeCommand = {
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Define o slowmode do canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption(opt => opt.setName('segundos').setDescription('Segundos (0 = desativar)').setRequired(true).setMinValue(0).setMaxValue(21600)),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const seconds = interaction.options.getInteger('segundos', true);
    const channel = interaction.channel as TextChannel;
    await channel.setRateLimitPerUser(seconds);
    await interaction.reply({
      content: seconds === 0 ? 'Slowmode desativado.' : `Slowmode definido para **${seconds}s**.`,
      ephemeral: true,
    });
  },
};

// ─── /say ────────────────────────────────────────────────────────────────────

export const sayCommand = {
  data: new SlashCommandBuilder()
    .setName('say')
    .setDescription('Bot envia uma mensagem no canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(opt => opt.setName('mensagem').setDescription('Texto para enviar').setRequired(true)),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const msg = interaction.options.getString('mensagem', true);
    const channel = interaction.channel as TextChannel;
    await channel.send(msg);
    await interaction.reply({ content: 'Mensagem enviada.', ephemeral: true });
  },
};

// ─── /userinfo ───────────────────────────────────────────────────────────────

export const userinfoCommand = {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Informacoes de um usuario')
    .addUserOption(opt => opt.setName('usuario').setDescription('Usuario (padrao: voce)').setRequired(false)),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const user = interaction.options.getUser('usuario') || interaction.user;
    const member = await interaction.guild!.members.fetch(user.id).catch(() => null);

    const created = Math.floor(user.createdTimestamp / 1000);
    const joined = member ? Math.floor(member.joinedTimestamp! / 1000) : null;
    const roles = member ? member.roles.cache.filter(r => r.id !== interaction.guild!.id).map(r => r.toString()).slice(0, 20).join(', ') || 'Nenhum' : 'N/A';

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x2b2d31)
          .setThumbnail(user.displayAvatarURL({ size: 256 }))
          .setDescription(
            [
              `**${user.tag}**`,
              '',
              `**ID:** \`${user.id}\``,
              `**Conta criada:** <t:${created}:R>`,
              joined ? `**Entrou no servidor:** <t:${joined}:R>` : '',
              `**Cargos:** ${roles}`,
            ].filter(Boolean).join('\n')
          ),
      ],
    });
  },
};

// ─── /serverinfo ─────────────────────────────────────────────────────────────

export const serverinfoCommand = {
  data: new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Informacoes do servidor'),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const guild = interaction.guild!;
    const owner = await guild.fetchOwner();
    const created = Math.floor(guild.createdTimestamp / 1000);

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setColor(0x2b2d31)
          .setThumbnail(guild.iconURL({ size: 256 }) || '')
          .setDescription(
            [
              `**${guild.name}**`,
              '',
              `**ID:** \`${guild.id}\``,
              `**Dono:** ${owner.user.tag}`,
              `**Membros:** ${guild.memberCount}`,
              `**Canais:** ${guild.channels.cache.size}`,
              `**Cargos:** ${guild.roles.cache.size}`,
              `**Criado:** <t:${created}:R>`,
              `**Boost:** Level ${guild.premiumTier} (${guild.premiumSubscriptionCount} boosts)`,
            ].join('\n')
          ),
      ],
    });
  },
};

// ─── Export all ──────────────────────────────────────────────────────────────

export const ALL_MOD_COMMANDS = [
  banCommand, kickCommand, muteCommand, unmuteCommand,
  clearCommand, lockCommand, unlockCommand, slowmodeCommand,
  sayCommand, userinfoCommand, serverinfoCommand,
];
