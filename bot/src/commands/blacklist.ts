import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  PermissionFlagsBits,
} from 'discord.js';
import {
  addToBlacklist,
  removeFromBlacklist,
  listBlacklist,
} from '../utils/blacklist';

export const blacklistCommand = {
  data: new SlashCommandBuilder()
    .setName('blacklist')
    .setDescription('Gerencia servidores bloqueados de utilizar o sistema de clonagem')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sub =>
      sub
        .setName('add')
        .setDescription('Bloqueia um servidor')
        .addStringOption(opt =>
          opt.setName('guild_id').setDescription('ID do servidor (snowflake)').setRequired(true)
        )
        .addStringOption(opt =>
          opt.setName('reason').setDescription('Motivo do bloqueio').setRequired(false)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName('remove')
        .setDescription('Remove um servidor da blacklist')
        .addStringOption(opt =>
          opt.setName('guild_id').setDescription('ID do servidor').setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub.setName('list').setDescription('Lista todos os servidores bloqueados')
    ),

  execute: async (interaction: ChatInputCommandInteraction) => {
    await interaction.deferReply({ ephemeral: true });

    const sub = interaction.options.getSubcommand();

    // ── ADD ──────────────────────────────────────────────────────────────────
    if (sub === 'add') {
      const guildId = interaction.options.getString('guild_id', true).trim();
      const reason  = interaction.options.getString('reason') ?? 'Sem motivo especificado';

      if (!/^\d{17,20}$/.test(guildId)) {
        await interaction.editReply({
          content: 'ID de servidor invalido. Deve ser um snowflake Discord com 17 a 20 digitos.',
        });
        return;
      }

      const result = await addToBlacklist(guildId, reason, interaction.user.tag);

      if (result.alreadyExists) {
        await interaction.editReply({
          content: `O servidor \`${guildId}\` ja esta na blacklist.`,
        });
        return;
      }

      if (!result.ok) {
        await interaction.editReply({
          content: 'Falha ao adicionar a blacklist. Verifique a conexao com o servidor.',
        });
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle('Servidor Bloqueado')
        .setColor(0xEF4444)
        .addFields(
          { name: 'Guild ID', value: `\`${guildId}\``, inline: true },
          { name: 'Motivo',   value: reason,            inline: true },
          { name: 'Por',      value: interaction.user.tag, inline: true },
        )
        .setFooter({ text: 'HOTH CLONER — Blacklist' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    }

    // ── REMOVE ───────────────────────────────────────────────────────────────
    else if (sub === 'remove') {
      const guildId = interaction.options.getString('guild_id', true).trim();

      const ok = await removeFromBlacklist(guildId);
      if (!ok) {
        await interaction.editReply({
          content: `Nao foi possivel remover \`${guildId}\`. Verifique se ele esta na blacklist.`,
        });
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle('Servidor Desbloqueado')
        .setColor(0x10B981)
        .setDescription(`O servidor \`${guildId}\` foi removido da blacklist e pode ser clonado novamente.`)
        .setFooter({ text: 'HOTH CLONER — Blacklist' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    }

    // ── LIST ─────────────────────────────────────────────────────────────────
    else if (sub === 'list') {
      const entries = await listBlacklist();

      if (entries.length === 0) {
        await interaction.editReply({
          content: 'A blacklist esta vazia. Nenhum servidor bloqueado.',
        });
        return;
      }

      const lines = entries.map((e, i) => {
        const date = new Date(e.created_at).toLocaleDateString('pt-BR');
        return `**${i + 1}.** \`${e.guild_id}\`\n> ${e.reason ?? 'Sem motivo'} — por **${e.added_by ?? 'N/A'}** — ${date}`;
      });

      const embed = new EmbedBuilder()
        .setTitle(`Blacklist — ${entries.length} servidor(es) bloqueado(s)`)
        .setColor(0xF59E0B)
        .setDescription(lines.slice(0, 20).join('\n\n'))
        .setFooter({
          text: `HOTH CLONER — Blacklist${entries.length > 20 ? ` — mostrando 20 de ${entries.length}` : ''}`,
        })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    }
  },
};
