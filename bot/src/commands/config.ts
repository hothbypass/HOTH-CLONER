/**
 * HOTH — Comando /config
 * Painel completo de configuracao: canais, cargos, permissoes, cooldown, MP, logs.
 * Tudo editavel via select menu + modals.
 */

import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  StringSelectMenuInteraction,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ModalSubmitInteraction,
  ChannelType,
} from 'discord.js';
import { ENV } from '../config/env';
import { getConfig, updateConfig, formatBRL } from '../utils/store';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_FILE = path.resolve(__dirname, '../../../.env');

export const configCommand = {
  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('Painel completo de configuracao do bot')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(opt =>
      opt.setName('secao')
        .setDescription('Secao para configurar')
        .setRequired(false)
        .addChoices(
          { name: 'Visao geral', value: 'geral' },
          { name: 'Canais de vendas', value: 'vendas' },
          { name: 'Canais de logs', value: 'logs' },
          { name: 'Cargos', value: 'cargos' },
          { name: 'Clone', value: 'clone' },
          { name: 'Mercado Pago', value: 'mp' },
          { name: 'Tickets', value: 'tickets' },
        )
    ),

  execute: async (interaction: ChatInputCommandInteraction) => {
    const secao = interaction.options.getString('secao') || 'geral';
    const embed = buildConfigEmbed(secao);

    const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('config_navigate')
        .setPlaceholder('Navegar secoes')
        .addOptions([
          { label: 'Visao geral', value: 'geral', description: 'Resumo de todas configuracoes' },
          { label: 'Canais de vendas', value: 'vendas', description: 'Vendas, entregas, avaliacoes' },
          { label: 'Canais de logs', value: 'logs', description: 'System, pedidos, saidas, etc' },
          { label: 'Cargos', value: 'cargos', description: 'Premium, comprador, staff' },
          { label: 'Clone', value: 'clone', description: 'Cooldown, fila, premium role' },
          { label: 'Mercado Pago', value: 'mp', description: 'Token, webhook' },
          { label: 'Tickets', value: 'tickets', description: 'Categoria, log, staff' },
        ])
    );

    const btnRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId('config_edit')
        .setLabel('Editar')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('config_testar_mp')
        .setLabel('Testar MP')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('config_reload')
        .setLabel('Recarregar')
        .setStyle(ButtonStyle.Secondary),
    );

    await interaction.reply({ embeds: [embed], components: [selectRow, btnRow], ephemeral: true });
  },
};

// ─── Build embed por secao ────────────────────────────────────────────────────

function buildConfigEmbed(secao: string): EmbedBuilder {
  const storeConfig = getConfig();
  const ch = (id: string) => id ? `<#${id}>` : '`---`';
  const rl = (id: string) => id ? `<@&${id}>` : '`---`';

  const embed = new EmbedBuilder().setColor(0x2b2d31).setFooter({ text: 'HOTH | Configuracao' }).setTimestamp();

  switch (secao) {
    case 'vendas':
      embed.setDescription([
        '**Configuracao — Canais de Vendas**',
        '',
        `**Canal de vendas:** ${ch(storeConfig.salesChannelId)}`,
        `**Log de vendas (admin):** ${ch(storeConfig.salesLogChannelId)}`,
        `**Canal entregas (publico):** ${ch(storeConfig.deliveryChannelId)}`,
        `**Canal avaliacoes:** ${ch(storeConfig.feedbackChannelId)}`,
        '',
        `**Footer texto:** \`${storeConfig.footerText}\``,
        '',
        '-# Use /config editar ou o botao Editar para alterar.',
      ].join('\n'));
      break;

    case 'logs':
      embed.setDescription([
        '**Configuracao — Canais de Logs**',
        '',
        `**System:** ${ch(ENV.LOG_SYSTEM_CHANNEL_ID)}`,
        `**Pedidos:** ${ch(ENV.LOG_PEDIDOS_CHANNEL_ID)}`,
        `**Notify:** ${ch(ENV.LOG_NOTIFY_CHANNEL_ID)}`,
        `**Saidas:** ${ch(ENV.LOG_SAIDAS_CHANNEL_ID)}`,
        `**Mensagens:** ${ch(ENV.LOG_MENSAGENS_CHANNEL_ID)}`,
        `**Trafego:** ${ch(ENV.LOG_TRAFEGO_CHANNEL_ID)}`,
        `**Ticket:** ${ch(ENV.LOG_TICKET_CHANNEL_ID)}`,
        `**Estoque:** ${ch(ENV.LOG_ESTOQUE_CHANNEL_ID)}`,
        '',
        '-# Canais de logs sao configurados no .env (requer restart).',
      ].join('\n'));
      break;

    case 'cargos':
      embed.setDescription([
        '**Configuracao — Cargos**',
        '',
        `**Cargo premium/prioridade:** ${rl(ENV.PREMIUM_ROLE_ID)}`,
        `**Cargo comprador:** ${rl(storeConfig.buyerRoleId || ENV.BUYER_ROLE_ID)}`,
        `**Cargo staff:** ${rl(ENV.STAFF_ROLE_ID)}`,
        '',
        '-# Cargo comprador pode ser editado via botao Editar.',
        '-# Os demais sao configurados no .env (requer restart).',
      ].join('\n'));
      break;

    case 'clone':
      embed.setDescription([
        '**Configuracao — Sistema de Clone**',
        '',
        `**Cooldown entre clones:** \`${ENV.CLONE_COOLDOWN_HOURS}h\``,
        `**Cargo premium (pula fila):** ${rl(ENV.PREMIUM_ROLE_ID)}`,
        `**Canal de logs clone:** ${ch(ENV.CLONE_LOG_CHANNEL_ID)}`,
        `**Servidor alvo:** \`${ENV.DISCORD_TARGET_GUILD_ID || 'Todos'}\``,
        '',
        '-# Cooldown e premium role sao configurados no .env.',
        '-# Use o botao Editar para alterar cooldown rapidamente.',
      ].join('\n'));
      break;

    case 'mp':
      embed.setDescription([
        '**Configuracao — Mercado Pago**',
        '',
        `**Token:** ${ENV.MP_ACCESS_TOKEN ? `\`${ENV.MP_ACCESS_TOKEN.slice(0, 20)}...\`` : '`Nao configurado`'}`,
        `**Webhook URL:** ${ENV.MP_WEBHOOK_URL ? `\`${ENV.MP_WEBHOOK_URL}\`` : '`---`'}`,
        `**Email payer:** \`${process.env.MP_PAYER_EMAIL || '---'}\``,
        '',
        `**Status:** ${ENV.MP_ACCESS_TOKEN ? 'Ativo' : 'Inativo'}`,
        '',
        '-# Token e webhook sao configurados no .env.',
        '-# Use o botao Testar MP para verificar a conexao.',
      ].join('\n'));
      break;

    case 'tickets':
      embed.setDescription([
        '**Configuracao — Tickets**',
        '',
        `**Categoria:** ${ch(ENV.TICKET_CATEGORY_ID)}`,
        `**Log de tickets:** ${ch(ENV.TICKET_LOG_CHANNEL_ID)}`,
        `**Cargo staff:** ${rl(ENV.STAFF_ROLE_ID)}`,
        '',
        '-# Configurados no .env (requer restart).',
      ].join('\n'));
      break;

    default: // geral
      embed.setDescription([
        '**HOTH — Painel de Configuracao**',
        '',
        '**Bot**',
        `> Servidor: \`${ENV.DISCORD_TARGET_GUILD_ID || 'Auto'}\``,
        `> Owners: \`${ENV.OWNER_DISCORD_IDS.join(', ')}\``,
        `> Cooldown clone: \`${ENV.CLONE_COOLDOWN_HOURS}h\``,
        '',
        '**Vendas**',
        `> Canal vendas: ${ch(storeConfig.salesChannelId)}`,
        `> Entregas: ${ch(storeConfig.deliveryChannelId)}`,
        `> Boas-vindas: ${ch(ENV.WELCOME_CHANNEL_ID)}`,
        `> Comprador: ${rl(storeConfig.buyerRoleId || ENV.BUYER_ROLE_ID)}`,
        '',
        '**Logs**',
        `> System: ${ch(ENV.LOG_SYSTEM_CHANNEL_ID)}`,
        `> Pedidos: ${ch(ENV.LOG_PEDIDOS_CHANNEL_ID)}`,
        `> Estoque: ${ch(ENV.LOG_ESTOQUE_CHANNEL_ID)}`,
        '',
        '**Mercado Pago**',
        `> Status: ${ENV.MP_ACCESS_TOKEN ? 'Ativo' : 'Inativo'}`,
        `> Webhook: ${ENV.MP_WEBHOOK_URL ? 'Configurado' : '---'}`,
        '',
        '-# Navegue pelas secoes no menu acima para ver detalhes.',
        '-# Use o botao Editar para alterar configuracoes rapidamente.',
      ].join('\n'));
      break;
  }

  return embed;
}

// ─── Handlers de interacao do /config ─────────────────────────────────────────

export async function handleConfigSelect(interaction: StringSelectMenuInteraction): Promise<boolean> {
  if (interaction.customId !== 'config_navigate') return false;

  const secao = interaction.values[0];
  const embed = buildConfigEmbed(secao);
  await interaction.update({ embeds: [embed] });
  return true;
}

export async function handleConfigButton(interaction: any): Promise<boolean> {
  const { customId } = interaction;

  // Navegar secao via select (handled above)
  if (customId === 'config_reload') {
    const embed = buildConfigEmbed('geral');
    await interaction.update({ embeds: [embed] });
    return true;
  }

  if (customId === 'config_testar_mp') {
    await interaction.deferReply({ ephemeral: true });
    try {
      const res = await fetch('https://api.mercadopago.com/v1/payments/search?limit=1', {
        headers: { 'Authorization': `Bearer ${ENV.MP_ACCESS_TOKEN}` },
      });
      if (res.ok) {
        await interaction.editReply({ content: 'Mercado Pago: Conexao OK. Token funcionando.' });
      } else {
        const body = await res.text().catch(() => '');
        await interaction.editReply({ content: `Mercado Pago: Erro ${res.status} — ${body.slice(0, 100)}` });
      }
    } catch (err: any) {
      await interaction.editReply({ content: `Mercado Pago: Falha na conexao — ${err.message}` });
    }
    return true;
  }

  if (customId === 'config_edit') {
    const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder: AR } = await import('discord.js');
    const modal = new ModalBuilder()
      .setCustomId('modal_config_edit')
      .setTitle('Editar Configuracoes');
    modal.addComponents(
      new (AR as any)().addComponents(
        new TextInputBuilder()
          .setCustomId('config_sales_channel')
          .setLabel('Canal de vendas (ID)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: 1234567890')
          .setRequired(false)
          .setValue(getConfig().salesChannelId || '')
      ),
      new (AR as any)().addComponents(
        new TextInputBuilder()
          .setCustomId('config_delivery_channel')
          .setLabel('Canal entregas (ID)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: 1234567890')
          .setRequired(false)
          .setValue(getConfig().deliveryChannelId || '')
      ),
      new (AR as any)().addComponents(
        new TextInputBuilder()
          .setCustomId('config_buyer_role')
          .setLabel('Cargo comprador (ID)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: 1234567890')
          .setRequired(false)
          .setValue(getConfig().buyerRoleId || '')
      ),
      new (AR as any)().addComponents(
        new TextInputBuilder()
          .setCustomId('config_footer')
          .setLabel('Texto do footer')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('HOTH VENDAS')
          .setRequired(false)
          .setValue(getConfig().footerText || 'HOTH VENDAS')
      ),
      new (AR as any)().addComponents(
        new TextInputBuilder()
          .setCustomId('config_cooldown')
          .setLabel('Cooldown clone (horas)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('1')
          .setRequired(false)
          .setValue(String(ENV.CLONE_COOLDOWN_HOURS))
      ),
    );
    await interaction.showModal(modal);
    return true;
  }

  return false;
}

export async function handleConfigModal(interaction: ModalSubmitInteraction): Promise<boolean> {
  if (interaction.customId !== 'modal_config_edit') return false;

  await interaction.deferReply({ ephemeral: true });

  const salesChannel = interaction.fields.getTextInputValue('config_sales_channel').trim();
  const deliveryChannel = interaction.fields.getTextInputValue('config_delivery_channel').trim();
  const buyerRole = interaction.fields.getTextInputValue('config_buyer_role').trim();
  const footer = interaction.fields.getTextInputValue('config_footer').trim();
  const cooldown = interaction.fields.getTextInputValue('config_cooldown').trim();

  const updates: Record<string, string> = {};
  if (salesChannel) updates.salesChannelId = salesChannel;
  if (deliveryChannel) updates.deliveryChannelId = deliveryChannel;
  if (buyerRole) updates.buyerRoleId = buyerRole;
  if (footer) updates.footerText = footer;

  if (Object.keys(updates).length > 0) {
    updateConfig(updates);
  }

  // Atualizar cooldown no .env
  if (cooldown && !isNaN(parseFloat(cooldown))) {
    try {
      let envContent = fs.readFileSync(ENV_FILE, 'utf-8');
      envContent = envContent.replace(
        /CLONE_COOLDOWN_HOURS=.*/,
        `CLONE_COOLDOWN_HOURS=${cooldown}`
      );
      fs.writeFileSync(ENV_FILE, envContent);
      // Atualizar em runtime
      (ENV as any).CLONE_COOLDOWN_HOURS = parseFloat(cooldown);
    } catch {/* ignore */}
  }

  const changes: string[] = [];
  if (salesChannel) changes.push(`Canal vendas: <#${salesChannel}>`);
  if (deliveryChannel) changes.push(`Canal entregas: <#${deliveryChannel}>`);
  if (buyerRole) changes.push(`Cargo comprador: <@&${buyerRole}>`);
  if (footer) changes.push(`Footer: \`${footer}\``);
  if (cooldown) changes.push(`Cooldown clone: \`${cooldown}h\``);

  if (changes.length === 0) {
    await interaction.editReply({ content: 'Nenhuma alteracao feita.' });
  } else {
    await interaction.editReply({
      content: `Configuracoes atualizadas:\n${changes.map(c => `> ${c}`).join('\n')}`,
    });
  }

  return true;
}
