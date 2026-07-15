import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  PermissionFlagsBits,
  TextChannel,
} from 'discord.js';
import { logger } from '../utils/logger';

export const setupPanelCommand = {
  data: new SlashCommandBuilder()
    .setName('setup-panel')
    .setDescription('Instala o painel de clonagem HOTH em um canal')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(option =>
      option
        .setName('canal')
        .setDescription('Canal onde o painel será enviado')
        .setRequired(true)
    ),

  execute: async (interaction: ChatInputCommandInteraction) => {
    await interaction.deferReply({ ephemeral: true });

    const channel = interaction.options.getChannel('canal', true) as TextChannel;

    if (!channel || !channel.isTextBased()) {
      await interaction.editReply({ content: 'Selecione um canal de texto valido.' });
      return;
    }

    logger.info(`[PANEL] Configurando painel em #${channel.name} por ${interaction.user.tag}`);

    const embed = new EmbedBuilder()
      .setTitle('HOTH CLONER — Sistema de Clonagem')
      .setDescription(
        [
          'Clone qualquer servidor Discord com precisão.',
          '',
          '**Como usar:**',
          '1. Clique em **Solicitar Clonagem** abaixo',
          '2. Preencha: ID de origem, ID de destino e seu token',
          '3. A clonagem é processada automaticamente',
          '4. Voce recebe o resultado por DM ao finalizar',
          '',
          '**Como obter seu token:**',
          '> 1. Abra o Discord no **navegador** (discord.com/app)',
          '> 2. Pressione `F12` → aba **Network**',
          '> 3. Recarregue a pagina (`Ctrl+R`)',
          '> 4. Clique em qualquer request → header **`Authorization`**',
          '> 5. Copie o valor — esse é o seu token',
          '',
          '⚠️ **Importante:** O token precisa ser de uma conta que **ja esta dentro** do servidor que voce quer clonar.',
          '',
          'Use **Ver Status** para acompanhar pedidos ativos.',
        ].join('\n')
      )
      .setColor(0x5865F2)
      .setFooter({ text: 'HOTH CLONER — Sistema Profissional de Clonagem' })
      .setTimestamp();

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId('panel_request_clone')
        .setLabel('Solicitar Clonagem')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('panel_check_status')
        .setLabel('Ver Status')
        .setStyle(ButtonStyle.Secondary)
    );

    try {
      await channel.send({ embeds: [embed], components: [row] });
      await interaction.editReply({
        content: `Painel instalado com sucesso em ${channel}.`,
      });
      logger.info(`[PANEL] Painel enviado em #${channel.name}`);
    } catch (err: any) {
      logger.error(`[PANEL] Erro ao enviar painel: ${err.message}`);
      await interaction.editReply({
        content: `Falha ao enviar painel: ${err.message}`,
      });
    }
  },
};
