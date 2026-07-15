import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
} from 'discord.js';
import { getRequestById } from '../utils/queue';

const STATUS_LABEL: Record<string, string> = {
  pending:    'Pendente',
  processing: 'Em processamento',
  completed:  'Concluido',
  failed:     'Falhou',
};

const STATUS_COLOR: Record<string, number> = {
  pending:    0x94A3B8,
  processing: 0xF59E0B,
  completed:  0x10B981,
  failed:     0xEF4444,
};

export const cloneStatusCommand = {
  data: new SlashCommandBuilder()
    .setName('clone-status')
    .setDescription('Verifica o status detalhado de um pedido de clonagem')
    .addStringOption(option =>
      option
        .setName('id')
        .setDescription('ID do pedido (ex: a1b2c3d4)')
        .setRequired(true)
        .setMinLength(4)
        .setMaxLength(20)
    ),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const requestId = interaction.options.getString('id', true).trim();
    const item = getRequestById(requestId);

    if (!item) {
      await interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setTitle('Pedido Nao Encontrado')
            .setDescription(
              `Nenhum pedido com ID \`${requestId}\` encontrado na fila atual.\n\n` +
              '> Os pedidos sao mantidos em memoria durante a sessao do bot.\n' +
              '> Use `/clone-history` para acessar o historico completo.'
            )
            .setColor(0x94A3B8)
            .setFooter({ text: 'HOTH CLONER' })
            .setTimestamp(),
        ],
        ephemeral: true,
      });
      return;
    }

    const isOwner = item.userId === interaction.user.id;
    const member = interaction.guild
      ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null)
      : null;
    const isAdmin = member?.permissions.has('Administrator') ?? false;

    if (!isOwner && !isAdmin) {
      await interaction.reply({
        content: 'Voce so pode verificar o status dos seus proprios pedidos.',
        ephemeral: true,
      });
      return;
    }

    const status = item.status;
    const label  = STATUS_LABEL[status] || status;
    const color  = STATUS_COLOR[status] || 0x94A3B8;

    const durationSec = item.startedAt && item.completedAt
      ? Math.round((item.completedAt.getTime() - item.startedAt.getTime()) / 1000)
      : null;

    const waitSec = item.startedAt
      ? Math.round((item.startedAt.getTime() - item.addedAt.getTime()) / 1000)
      : null;

    const lines = [
      `**ID do Pedido:** \`${item.id}\``,
      `**Status:** ${label.toUpperCase()}`,
      `**Solicitante:** ${item.username}`,
      `**Prioridade:** ${item.priority ? 'Premium' : 'Normal'}`,
      '',
      `**Servidor Origem:** \`${item.sourceId}\``,
      `**Servidor Destino:** \`${item.targetId}\``,
      '',
      `**Adicionado:** <t:${Math.floor(item.addedAt.getTime() / 1000)}:R>`,
    ];

    if (item.startedAt) {
      lines.push(`**Iniciado:** <t:${Math.floor(item.startedAt.getTime() / 1000)}:R>`);
    }
    if (waitSec !== null && item.startedAt) {
      lines.push(`**Tempo na fila:** ${waitSec}s`);
    }
    if (item.completedAt) {
      lines.push(`**Concluido:** <t:${Math.floor(item.completedAt.getTime() / 1000)}:R>`);
    }
    if (durationSec !== null) {
      lines.push(`**Duracao:** ${durationSec}s`);
    }

    if (status === 'failed' && item.error) {
      lines.push('', '**Erro:**', `\`\`\`${item.error.substring(0, 400)}\`\`\``);
    }

    lines.push('', '**Opcoes configuradas:**');
    const opts = item.options;
    if (opts.cloneName)             lines.push('> Nome do servidor');
    if (opts.cloneIcon)             lines.push('> Icone do servidor');
    if (opts.cloneRoles)            lines.push('> Cargos');
    if (opts.cloneChannels)         lines.push('> Canais e categorias');
    if (opts.cloneEmojis)           lines.push('> Emojis');
    if (opts.cloneStickers)         lines.push('> Stickers');
    if (opts.deleteExistingChannels) lines.push('> Canais do destino removidos antes de clonar');
    if (opts.deleteExistingRoles)    lines.push('> Cargos do destino removidos antes de clonar');

    const embed = new EmbedBuilder()
      .setTitle(`HOTH CLONER — Pedido ${requestId}`)
      .setDescription(lines.join('\n'))
      .setColor(color)
      .setFooter({ text: 'HOTH CLONER' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};
