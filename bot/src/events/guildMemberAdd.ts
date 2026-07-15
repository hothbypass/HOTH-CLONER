/**
 * HOTH VENDAS — Sistema de Boas-Vindas
 * Envia embed no canal configurado quando um novo membro entra.
 */

import { GuildMember, EmbedBuilder, TextChannel } from 'discord.js';
import { logger } from '../utils/logger';
import { ENV } from '../config/env';

// Canal de boas-vindas — configure no .env ou altere aqui
const WELCOME_CHANNEL_ID = process.env.WELCOME_CHANNEL_ID || '';

export default {
  name: 'guildMemberAdd',
  async execute(member: GuildMember) {
    const channelId = WELCOME_CHANNEL_ID;
    if (!channelId) return;

    try {
      const channel = await member.guild.channels.fetch(channelId);
      if (!channel?.isTextBased()) return;

      const memberCount = member.guild.memberCount;
      const createdAt = member.user.createdAt;
      const accountAgeDays = Math.floor((Date.now() - createdAt.getTime()) / (1000 * 60 * 60 * 24));
      const avatarUrl = member.user.displayAvatarURL({ size: 256 });
      const time = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

      const embed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setThumbnail(avatarUrl)
        .setDescription(
          [
            '**Novo membro!**',
            '',
            `<@${member.id}> Entrou no servidor!`,
            '',
            `- Membro n: \`${memberCount}\``,
            `- A conta possui \`${accountAgeDays}\` dia(s) de criacao!`,
          ].join('\n')
        )
        .setFooter({ text: `Hoje as ${time}` });

      await (channel as TextChannel).send({ embeds: [embed] });
      logger.info(`[WELCOME] ${member.user.tag} entrou — membro #${memberCount}`);

      // Log de tráfego
      const { logTrafego } = await import('../utils/botLogs.js');
      logTrafego(`**Entrada:** ${member.user.tag} — Membros: ${memberCount}`);
    } catch (err: any) {
      logger.warn(`[WELCOME] Erro ao enviar boas-vindas: ${err.message}`);
    }
  },
};
