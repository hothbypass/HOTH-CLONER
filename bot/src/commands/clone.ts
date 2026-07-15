import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  GuildMember,
} from 'discord.js';
import { logger } from '../utils/logger';
import { ENV } from '../config/env';
import {
  addToQueue,
  getUserCooldown,
  fetchSnapshotSummary,
  createPreviewEmbed,
} from '../utils/queue';
import { nanoid } from '../utils/nanoid.js';
import { storePendingPreview } from '../utils/pendingPreviews';
import { cleanToken } from '../utils/cleanToken';

function hasPremiumRole(member: GuildMember | null): boolean {
  if (!member) return false;
  if (ENV.OWNER_DISCORD_IDS.length > 0 && ENV.OWNER_DISCORD_IDS.includes(member.id)) return true;
  if (!ENV.PREMIUM_ROLE_ID) return true;
  if (member.roles.cache.has(ENV.PREMIUM_ROLE_ID)) return true;
  return member.permissions.has('Administrator');
}

function parseOptions(optionsRaw: string) {
  const hasOption = (keyword: string) =>
    optionsRaw === '' || optionsRaw.includes(keyword);
  return {
    cloneName:              hasOption('nome')    || hasOption('name'),
    cloneIcon:              hasOption('icone')   || hasOption('icon'),
    cloneRoles:             hasOption('cargos')  || hasOption('roles'),
    cloneChannels:          hasOption('canais')  || hasOption('channels'),
    clonePermissions:       hasOption('permissoes') || hasOption('permissions'),
    cloneEmojis:            hasOption('emojis'),
    cloneStickers:          hasOption('stickers'),
    deleteExistingChannels: true,
    deleteExistingRoles:    true,
  };
}

export const cloneCommand = {
  data: new SlashCommandBuilder()
    .setName('clone')
    .setDescription('Solicita a clonagem de um servidor Discord')
    .addStringOption(option =>
      option.setName('origem')
        .setDescription('ID do servidor que vai ser clonado')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('destino')
        .setDescription('ID do seu servidor de destino')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('token')
        .setDescription('Token do Discord da conta que realizara a clonagem')
        .setRequired(true))
    .addStringOption(option =>
      option.setName('opcoes')
        .setDescription('Opcoes especificas (vazio = clonar tudo): cargos, canais, emojis, stickers, nome, icone')
        .setRequired(false)),

  execute: async (interaction: ChatInputCommandInteraction) => {
    // Cooldown check
    if (ENV.CLONE_COOLDOWN_HOURS > 0) {
      const cooldownExpiry = getUserCooldown(interaction.user.id);
      if (cooldownExpiry) {
        const ts = Math.floor(cooldownExpiry.getTime() / 1000);
        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setTitle('Cooldown Ativo')
              .setDescription(
                `Voce realizou uma clonagem recentemente.\n\n` +
                `Proxima clonagem disponivel: <t:${ts}:R>\n` +
                `Cooldown configurado: ${ENV.CLONE_COOLDOWN_HOURS}h entre clonagens.`
              )
              .setColor(0xF59E0B)
              .setFooter({ text: 'HOTH CLONER' })
              .setTimestamp(),
          ],
          ephemeral: true,
        });
        return;
      }
    }

    const sourceId   = interaction.options.getString('origem', true).trim();
    const targetId   = interaction.options.getString('destino', true).trim();
    const token      = cleanToken(interaction.options.getString('token', true));
    const optionsRaw = (interaction.options.getString('opcoes') || '').toLowerCase();
    const options    = parseOptions(optionsRaw);

    const member = interaction.guild
      ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null)
      : null;
    const premium = hasPremiumRole(member as GuildMember | null);

    logger.info(`[CLONE] /clone solicitado por ${interaction.user.tag}: ${sourceId} -> ${targetId}${premium ? ' [PREMIUM]' : ''}`);

    await interaction.deferReply({ ephemeral: true });

    try {
      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setTitle('Verificando servidor de origem...')
            .setDescription('Aguarde enquanto coletamos as informacoes do servidor.')
            .setColor(0x5865F2)
            .setFooter({ text: 'HOTH CLONER' }),
        ],
      });

      const summary = await fetchSnapshotSummary(sourceId, token);
      const requestId = nanoid(8);

      const previewItem = {
        id: requestId,
        userId: interaction.user.id,
        username: interaction.user.tag,
        sourceId,
        targetId,
        options,
        priority: premium,
        snapshotSummary: summary,
        userToken: token,
      };

      storePendingPreview(previewItem);

      const confirmRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(`confirm_preview:${requestId}`)
          .setLabel('Confirmar Clonagem')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`cancel_preview:${requestId}`)
          .setLabel('Cancelar')
          .setStyle(ButtonStyle.Danger),
      );

      await interaction.editReply({
        embeds: [createPreviewEmbed(previewItem, summary)],
        components: [confirmRow],
      });

    } catch (err: any) {
      logger.error(`[CLONE] Erro ao buscar servidor ${sourceId}: ${err.message}`);

      let errDescription = `**Erro:** ${err.message}\n\n`;
      if (err.message.includes('401') || err.message.includes('invalido') || err.message.includes('expirado')) {
        errDescription +=
          '**Como obter um token valido:**\n' +
          '> 1. Abra o Discord no navegador (discord.com/app)\n' +
          '> 2. Pressione F12 → aba **Network**\n' +
          '> 3. Recarregue a pagina e clique em qualquer request\n' +
          '> 4. Procure o header `Authorization` e copie o valor';
      } else if (err.message.includes('403') || err.message.includes('nao e membro')) {
        errDescription +=
          '**Solucao:** Use o token de uma conta que ja e membro do servidor de origem.\n' +
          '> O token e valido, mas essa conta nao tem acesso ao servidor.';
      } else if (err.message.includes('404') || err.message.includes('nao encontrado')) {
        errDescription +=
          '**Solucao:** Confirme o ID do servidor.\n' +
          '> Ative o Modo Dev: Configuracoes → Avancado → Modo Desenvolvedor\n' +
          '> Clique com botao direito no servidor → Copiar ID';
      }

      await interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setTitle('Falha ao verificar servidor de origem')
            .setDescription(errDescription)
            .setColor(0xEF4444)
            .setFooter({ text: 'HOTH CLONER' })
            .setTimestamp(),
        ],
        components: [],
      });
    }
  },
};
