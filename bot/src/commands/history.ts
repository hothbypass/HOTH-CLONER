import { SlashCommandBuilder, ChatInputCommandInteraction, EmbedBuilder } from 'discord.js';
import { logger } from '../utils/logger';
import { getUserRequests, getQueueStatus } from '../utils/queue';
import { getUserRequestsFromDb, getQueueStatsFromDb } from '../utils/api';

const STATUS_EMOJI: Record<string, string> = {
  pending: '⏳',
  processing: '🔄',
  completed: '✅',
  failed: '❌',
};

export const historyCommand = {
  data: new SlashCommandBuilder()
    .setName('clone-history')
    .setDescription('Exibe histórico de clonagem do HOTH CLONER'),

  execute: async (interaction: ChatInputCommandInteraction) => {
    await interaction.deferReply({ ephemeral: true });
    logger.info(`Comando /clone-history recebido de ${interaction.user.tag}`);

    // ── 1. In-memory queue (current session) ──────────────────────────────────
    const memRequests = getUserRequests(interaction.user.id);
    const memStats = getQueueStatus();

    // ── 2. Persistent DB history (all sessions) ───────────────────────────────
    const dbRequests = await getUserRequestsFromDb(interaction.user.id);
    const dbStats   = await getQueueStatsFromDb();

    const embed = new EmbedBuilder()
      .setTitle('📋 HOTH CLONER — Histórico de Clonagens')
      .setColor('#06b6d4')
      .setFooter({ text: 'HOTH CLONER PRO' })
      .setTimestamp();

    // ── 3. Build request lines ─────────────────────────────────────────────────
    const lines: string[] = [];

    // DB rows (persistent — most recent first)
    if (dbRequests.length > 0) {
      for (const r of dbRequests.slice(0, 10)) {
        const emoji = STATUS_EMOJI[r.status] || '❓';
        const date  = new Date(r.created_at).toLocaleDateString('pt-BR', {
          day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
        });
        lines.push(
          `${emoji} \`#${r.id}\` — **${r.status.toUpperCase()}** • ${date}\n` +
          `   Origem: \`${r.source_guild_id}\` → Destino: \`${r.target_guild_id}\``
        );
      }
    }

    // Memory-only rows not yet in DB (queued this session)
    for (const r of memRequests.slice(-5).reverse()) {
      // Avoid duplicates if the bot already persisted to DB
      const alreadyInDb = dbRequests.some(
        d => d.source_guild_id === r.sourceId && d.target_guild_id === r.targetId
      );
      if (!alreadyInDb) {
        const emoji = STATUS_EMOJI[r.status] || '❓';
        const date  = r.addedAt.toLocaleDateString('pt-BR', {
          day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
        });
        lines.push(
          `${emoji} \`${r.id}\` — **${r.status.toUpperCase()}** • ${date} *(sessão atual)*\n` +
          `   Origem: \`${r.sourceId}\` → Destino: \`${r.targetId}\``
        );
      }
    }

    if (lines.length === 0) {
      embed.setDescription(
        [
          '📭 Nenhuma clonagem encontrada para seu usuário.',
          '',
          'Use o painel de clonagem ou o comando `/clone` para iniciar.',
        ].join('\n')
      );
    } else {
      embed.setDescription(lines.join('\n\n'));
    }

    // ── 4. Global queue stats (DB + memory merged) ────────────────────────────
    const mergedStats = {
      pending:    dbStats.pending    + memStats.pending,
      processing: dbStats.processing + memStats.processing,
      completed:  dbStats.completed  + memStats.completed,
      failed:     dbStats.failed     + memStats.failed,
    };

    embed.addFields({
      name: '📊 Fila Global (persistida)',
      value: [
        `⏳ Pendentes: **${mergedStats.pending}**`,
        `🔄 Em processo: **${mergedStats.processing}**`,
        `✅ Concluídos: **${mergedStats.completed}**`,
        `❌ Falhados: **${mergedStats.failed}**`,
      ].join(' | '),
      inline: false,
    });

    await interaction.editReply({ embeds: [embed] });
  },
};
