/**
 * HOTH — Log de mensagens deletadas e editadas
 */

import { Message, PartialMessage } from 'discord.js';
import { logMensagem } from '../utils/botLogs';

export async function handleMessageDelete(message: Message | PartialMessage): Promise<void> {
  // Ignorar DMs e mensagens de bots
  if (!message.guild) return;
  if (message.author?.bot) return;

  const content = message.content?.substring(0, 500) || '*Sem conteudo (embed/imagem)*';
  const author = message.author?.tag || 'Desconhecido';
  const channel = message.channel;

  logMensagem(
    [
      `**Mensagem deletada**`,
      '',
      `**Autor:** ${author}`,
      `**Canal:** <#${channel.id}>`,
      `**Conteudo:**`,
      `> ${content.replace(/\n/g, '\n> ')}`,
    ].join('\n')
  );
}

export async function handleMessageUpdate(
  oldMessage: Message | PartialMessage,
  newMessage: Message | PartialMessage,
): Promise<void> {
  // Ignorar DMs, bots, e embeds
  if (!newMessage.guild) return;
  if (newMessage.author?.bot) return;
  if (oldMessage.content === newMessage.content) return;

  const oldContent = oldMessage.content?.substring(0, 300) || '*vazio*';
  const newContent = newMessage.content?.substring(0, 300) || '*vazio*';
  const author = newMessage.author?.tag || 'Desconhecido';

  logMensagem(
    [
      `**Mensagem editada**`,
      '',
      `**Autor:** ${author}`,
      `**Canal:** <#${newMessage.channel.id}>`,
      `**Antes:**`,
      `> ${oldContent.replace(/\n/g, '\n> ')}`,
      `**Depois:**`,
      `> ${newContent.replace(/\n/g, '\n> ')}`,
    ].join('\n')
  );
}
