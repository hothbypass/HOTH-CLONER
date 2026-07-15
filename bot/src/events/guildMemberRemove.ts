/**
 * HOTH — Log de saída de membros
 */

import { GuildMember, PartialGuildMember } from 'discord.js';
import { logSaida, logTrafego } from '../utils/botLogs';

export default {
  name: 'guildMemberRemove',
  async execute(member: GuildMember | PartialGuildMember) {
    const tag = member.user?.tag || 'Desconhecido';
    const id = member.user?.id || '?';
    const roles = member.roles?.cache
      .filter(r => r.id !== member.guild.id)
      .map(r => r.name)
      .join(', ') || 'Nenhum';

    const joinedAt = member.joinedAt
      ? `<t:${Math.floor(member.joinedAt.getTime() / 1000)}:R>`
      : 'Desconhecido';

    logSaida(
      [
        `**Membro saiu**`,
        '',
        `**Usuario:** ${tag} (\`${id}\`)`,
        `**Entrou:** ${joinedAt}`,
        `**Cargos:** ${roles}`,
        `**Membros agora:** ${member.guild.memberCount}`,
      ].join('\n')
    );

    logTrafego(`**Saida:** ${tag} — Membros: ${member.guild.memberCount}`);
  },
};
