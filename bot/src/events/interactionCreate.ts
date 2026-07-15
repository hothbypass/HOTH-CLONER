import {
  BaseInteraction,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  GuildMember,
} from 'discord.js';
import { vendasCommand, VENDAS_COMMAND_MAP } from '../commands/vendas';
import { ticketCommand, handleTicketSelect, handleTicketClose } from '../commands/ticket';
import { saldoCommand, recargaCommand, addSaldoCommand } from '../commands/saldo';
import { cupomCommand } from '../commands/cupom';
import { estatisticasCommand } from '../commands/estatisticas';
import { ALL_MOD_COMMANDS } from '../commands/mod';
import { configCommand, handleConfigSelect, handleConfigButton, handleConfigModal } from '../commands/config';
import { editarCommand, handleEditSelect, handleEditModal } from '../commands/editar';
import { handleVendasInteraction } from './vendasInteractions';
import { logger } from '../utils/logger';
import { cloneCommand } from '../commands/clone';
import { historyCommand } from '../commands/history';
import { setupPanelCommand } from '../commands/setupPanel';
import { cloneStatusCommand } from '../commands/cloneStatus';
import { blacklistCommand } from '../commands/blacklist';
import {
  addToQueue,
  getUserRequests,
  getQueueStatus,
  getUserCooldown,
  fetchSnapshotSummary,
  createPreviewEmbed,
} from '../utils/queue';
import { getUserRequestsFromDb, getQueueStatsFromDb } from '../utils/api';
import { nanoid } from '../utils/nanoid.js';
import { ENV } from '../config/env';
import { pendingPreviews, storePendingPreview } from '../utils/pendingPreviews';
import { cleanToken } from '../utils/cleanToken';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function hasPremiumRole(member: GuildMember | null): boolean {
  if (!member) return false;
  if (ENV.OWNER_DISCORD_IDS.length > 0 && ENV.OWNER_DISCORD_IDS.includes(member.id)) return true;
  if (!ENV.PREMIUM_ROLE_ID) return true;
  if (member.roles.cache.has(ENV.PREMIUM_ROLE_ID)) return true;
  return member.permissions.has('Administrator');
}

function getStatusLabel(status: string): string {
  const map: Record<string, string> = {
    pending:    'Pendente',
    processing: 'Em processamento',
    completed:  'Concluido',
    failed:     'Falhou',
  };
  return map[status] || status;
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

// ─── Event Handler ────────────────────────────────────────────────────────────

export async function handleInteraction(interaction: BaseInteraction) {
  try {
    // ─── AUTOCOMPLETE ────────────────────────────────────────────────
    if (interaction.isAutocomplete()) {
      if (interaction.commandName === 'vendas' || VENDAS_COMMAND_MAP[interaction.commandName]) {
        const focused = interaction.options.getFocused(true);
        const { getAllProducts, getProductById } = await import('../utils/store.js');

        if (focused.name === 'produto_id') {
          const products = getAllProducts();
          const filtered = products
            .filter(p => p.name.toLowerCase().includes(focused.value.toLowerCase()) || p.id.includes(focused.value))
            .slice(0, 25);
          await interaction.respond(
            filtered.map(p => ({ name: `${p.name} (${p.id})`, value: p.id }))
          );
        } else if (focused.name === 'variacao_id') {
          const productId = interaction.options.getString('produto_id') || '';
          const product = getProductById(productId);
          if (product) {
            const filtered = product.variations
              .filter(v => v.name.toLowerCase().includes(focused.value.toLowerCase()) || v.id.includes(focused.value))
              .slice(0, 25);
            await interaction.respond(
              filtered.map(v => ({ name: `${v.name} — ${v.id}`, value: v.id }))
            );
          } else {
            await interaction.respond([]);
          }
        } else {
          await interaction.respond([]);
        }
      }
      return;
    }

    // ─── SLASH COMMANDS ──────────────────────────────────────────────
    if (interaction.isChatInputCommand()) {
      const { commandName } = interaction;
      try {
        if (commandName === 'clone') {
          await cloneCommand.execute(interaction);
        } else if (commandName === 'clone-history') {
          await historyCommand.execute(interaction);
        } else if (commandName === 'setup-panel') {
          await setupPanelCommand.execute(interaction);
        } else if (commandName === 'clone-status') {
          await cloneStatusCommand.execute(interaction);
        } else if (commandName === 'blacklist') {
          await blacklistCommand.execute(interaction);
        } else if (commandName === 'vendas') {
          await vendasCommand.execute(interaction);
        } else if (commandName === 'ticket') {
          await ticketCommand.execute(interaction);
        } else if (commandName === 'saldo') {
          await saldoCommand.execute(interaction);
        } else if (commandName === 'recarga') {
          await recargaCommand.execute(interaction);
        } else if (commandName === 'addsaldo') {
          await addSaldoCommand.execute(interaction);
        } else if (commandName === 'cupom') {
          await cupomCommand.execute(interaction);
        } else if (commandName === 'estatisticas') {
          await estatisticasCommand.execute(interaction);
        } else if (commandName === 'config') {
          await configCommand.execute(interaction);
        } else if (commandName === 'editar') {
          await editarCommand.execute(interaction);
        } else if (commandName === 'solicitarestoque') {
          const { solicitarEstoqueCommand } = await import('../commands/solicitarEstoque.js');
          await solicitarEstoqueCommand.execute(interaction);
        } else {
          // Check mod commands
          const modCmd = ALL_MOD_COMMANDS.find(c => c.data.name === commandName);
          if (modCmd) {
            await modCmd.execute(interaction);
          } else if (VENDAS_COMMAND_MAP[commandName]) {
            const sub = VENDAS_COMMAND_MAP[commandName];
            (interaction.options as any).getSubcommand = () => sub;
            await vendasCommand.execute(interaction);
          }
        }
      } catch (err: any) {
        logger.error(`[COMMAND] Erro em /${commandName}: ${err.message}`);
        const reply = { content: 'Ocorreu um erro ao executar este comando.', ephemeral: true };
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(reply);
        } else {
          await interaction.reply(reply);
        }
      }

    // ─── BUTTON INTERACTIONS ─────────────────────────────────────────
    } else if (interaction.isButton()) {
      const { customId } = interaction;
      logger.info(`[BUTTON] ${customId} por ${interaction.user.tag}`);

      // ── VENDAS buttons ────────────────────────────────────────────
      if (customId.startsWith('vendas_') || customId.startsWith('cart_')) {
        await handleVendasInteraction(interaction);
        return;
      }

      // ── CONFIG buttons ────────────────────────────────────────────
      if (customId.startsWith('config_')) {
        await handleConfigButton(interaction);
        return;
      }

      // ── TICKET close button ───────────────────────────────────────
      if (customId === 'ticket_close') {
        await handleTicketClose(interaction);
        return;
      }

      // ── Open clone request modal ──────────────────────────────────
      if (customId === 'panel_request_clone') {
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
                    `Proxima clonagem disponivel: <t:${ts}:R> (<t:${ts}:t>)\n\n` +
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

        const modal = new ModalBuilder()
          .setCustomId('modal_clone_request')
          .setTitle('HOTH CLONER — Solicitar Clonagem');

        const sourceInput = new TextInputBuilder()
          .setCustomId('source_guild_id')
          .setLabel('ID do servidor que vai ser clonado')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: 123456789012345678')
          .setRequired(true)
          .setMinLength(15)
          .setMaxLength(25);

        const targetInput = new TextInputBuilder()
          .setCustomId('target_guild_id')
          .setLabel('ID do seu servidor de destino')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: 123456789012345678')
          .setRequired(true)
          .setMinLength(15)
          .setMaxLength(25);

        const tokenInput = new TextInputBuilder()
          .setCustomId('user_token')
          .setLabel('Token do Discord')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Cole aqui o token da conta que sera usada para clonar')
          .setRequired(true)
          .setMinLength(50)
          .setMaxLength(200);

        const optionsInput = new TextInputBuilder()
          .setCustomId('clone_options')
          .setLabel('Opcoes (deixe vazio para clonar tudo)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('cargos, canais, emojis, stickers, nome, icone')
          .setRequired(false);

        modal.addComponents(
          new ActionRowBuilder<TextInputBuilder>().addComponents(sourceInput),
          new ActionRowBuilder<TextInputBuilder>().addComponents(targetInput),
          new ActionRowBuilder<TextInputBuilder>().addComponents(tokenInput),
          new ActionRowBuilder<TextInputBuilder>().addComponents(optionsInput),
        );

        await interaction.showModal(modal);

      // ── Queue status panel button ─────────────────────────────────
      } else if (customId === 'panel_check_status') {
        await interaction.deferReply({ ephemeral: true });

        const memRequests  = getUserRequests(interaction.user.id);
        const memStats     = getQueueStatus();
        const dbRequests   = await getUserRequestsFromDb(interaction.user.id);
        const dbStats      = await getQueueStatsFromDb();

        const cooldownExpiry = ENV.CLONE_COOLDOWN_HOURS > 0
          ? getUserCooldown(interaction.user.id)
          : null;

        const totalPending    = dbStats.pending    + memStats.pending;
        const totalProcessing = dbStats.processing + memStats.processing;
        const totalCompleted  = dbStats.completed  + memStats.completed;

        const reqLines: string[] = [];
        for (const r of dbRequests.slice(0, 5)) {
          reqLines.push(`\`#${r.id}\` — ${getStatusLabel(r.status)} **[${r.status.toUpperCase()}]**`);
        }
        if (reqLines.length === 0) {
          for (const r of memRequests.slice(-5).reverse()) {
            reqLines.push(`\`${r.id}\` — **${getStatusLabel(r.status)}** (sessao atual)`);
          }
        }

        const embed = new EmbedBuilder()
          .setTitle('HOTH CLONER — Status da Fila')
          .setColor(0x5865F2)
          .addFields(
            {
              name: 'Fila Global',
              value: `Pendentes: **${totalPending}** | Em processamento: **${totalProcessing}** | Concluidos: **${totalCompleted}**`,
              inline: false,
            },
            {
              name: 'Seus Pedidos',
              value: reqLines.length > 0
                ? reqLines.join('\n')
                : 'Nenhum pedido encontrado.',
              inline: false,
            },
            {
              name: 'Cooldown',
              value: cooldownExpiry
                ? `Proxima clonagem: <t:${Math.floor(cooldownExpiry.getTime() / 1000)}:R>`
                : 'Disponivel agora',
              inline: false,
            },
          )
          .setFooter({ text: 'HOTH CLONER' })
          .setTimestamp();

        await interaction.editReply({ embeds: [embed] });

      // ── Confirm preview → add to queue ────────────────────────────
      } else if (customId.startsWith('confirm_preview:')) {
        const requestId = customId.split(':')[1];
        if (!requestId) {
          await interaction.update({ content: 'ID de pedido invalido.', embeds: [], components: [] });
          return;
        }

        const preview = pendingPreviews.get(requestId);
        if (!preview) {
          await interaction.update({
            content: 'Previa expirada (5 minutos). Faca o pedido novamente.',
            embeds: [],
            components: [],
          });
          return;
        }
        pendingPreviews.delete(requestId);

        if (preview.userId !== interaction.user.id) {
          await interaction.reply({
            content: 'Apenas quem fez o pedido pode confirma-lo.',
            ephemeral: true,
          });
          return;
        }

        if (ENV.CLONE_COOLDOWN_HOURS > 0) {
          const cooldownExpiry = getUserCooldown(interaction.user.id);
          if (cooldownExpiry) {
            await interaction.update({
              content: `Cooldown ativo. Proxima clonagem <t:${Math.floor(cooldownExpiry.getTime() / 1000)}:R>.`,
              embeds: [],
              components: [],
            });
            return;
          }
        }

        addToQueue(preview);
        const queueStatus = getQueueStatus();

        await interaction.update({
          embeds: [
            new EmbedBuilder()
              .setTitle('Clonagem Confirmada')
              .setDescription(
                [
                  `**ID do Pedido:** \`${requestId}\``,
                  `**Posicao na fila:** #${queueStatus.pending}`,
                  `**Prioridade:** ${preview.priority ? 'Premium' : 'Normal'}`,
                  '',
                  'Voce recebera uma DM quando a clonagem iniciar e ao concluir.',
                  `Use \`/clone-status ${requestId}\` para acompanhar o progresso.`,
                ].join('\n')
              )
              .setColor(0x10B981)
              .setFooter({ text: 'HOTH CLONER' })
              .setTimestamp(),
          ],
          components: [],
        });

        logger.info(`[QUEUE] Pedido ${requestId} confirmado por ${interaction.user.tag}${preview.priority ? ' [PREMIUM]' : ''}`);

      // ── Cancel preview ────────────────────────────────────────────
      } else if (customId.startsWith('cancel_preview:')) {
        const requestId = customId.split(':')[1];
        if (requestId) pendingPreviews.delete(requestId);

        await interaction.update({
          content: 'Clonagem cancelada.',
          embeds: [],
          components: [],
        });
      }

    // ─── STRING SELECT MENU ─────────────────────────────────────────
    } else if (interaction.isStringSelectMenu()) {
      if (interaction.customId.startsWith('vendas_')) {
        // Recarga select
        if (interaction.customId === 'vendas_recarga_select') {
          const amountCents = parseInt(interaction.values[0]);
          const { createPixPayment } = await import('../utils/mercadopago.js');
          const { createPendingPayment, formatBRL } = await import('../utils/store.js');

          const externalRef = `recarga_${interaction.user.id}_${Date.now()}`;
          const pixResult = await createPixPayment(
            amountCents,
            `Recarga de saldo HOTH VENDAS`,
            externalRef,
          );

          if (!pixResult.success || !pixResult.qrCode) {
            await interaction.reply({ content: `Erro ao gerar PIX: ${pixResult.error || 'desconhecido'}`, ephemeral: true });
            return;
          }

          createPendingPayment({
            mpPaymentId: pixResult.paymentId ?? undefined,
            mpExternalRef: externalRef,
            productId: '__RECARGA__',
            variationId: '__RECARGA__',
            buyerId: interaction.user.id,
            buyerTag: interaction.user.tag,
            price: amountCents,
            qrCode: pixResult.qrCode,
            qrCodeBase64: pixResult.qrCodeBase64,
          });

          const { EmbedBuilder: EB } = await import('discord.js');
          await interaction.reply({
            embeds: [
              new EB()
                .setColor(0x2b2d31)
                .setDescription(
                  [
                    `**Recarga de ${formatBRL(amountCents)}**`,
                    '',
                    '**PIX Copia e Cola:**',
                    `\`\`\`${pixResult.qrCode}\`\`\``,
                    '',
                    'Apos o pagamento, o saldo sera adicionado automaticamente.',
                    'Este PIX expira em 30 minutos.',
                  ].join('\n')
                )
                .setFooter({ text: `Ref: ${externalRef}` }),
            ],
            ephemeral: true,
          });
          return;
        }

        await handleVendasInteraction(interaction);
        return;
      }
      if (interaction.customId === 'ticket_open_select') {
        await handleTicketSelect(interaction);
        return;
      }
      if (interaction.customId.startsWith('edit_product_select:')) {
        await handleEditSelect(interaction);
        return;
      }
      if (interaction.customId === 'config_navigate') {
        await handleConfigSelect(interaction);
        return;
      }

    // ─── MODAL SUBMISSIONS ───────────────────────────────────────────
    } else if (interaction.isModalSubmit()) {
      // ── VENDAS modals ─────────────────────────────────────────────
      if (interaction.customId.startsWith('modal_vendas_')) {
        await handleVendasInteraction(interaction);
        return;
      }
      if (interaction.customId.startsWith('modal_edit_')) {
        await handleEditModal(interaction);
        return;
      }
      if (interaction.customId === 'modal_config_edit') {
        await handleConfigModal(interaction);
        return;
      }

      if (interaction.customId === 'modal_clone_request') {
        await interaction.deferReply({ ephemeral: true });

        const sourceId   = interaction.fields.getTextInputValue('source_guild_id').trim();
        const targetId   = interaction.fields.getTextInputValue('target_guild_id').trim();
        const token      = cleanToken(interaction.fields.getTextInputValue('user_token'));
        const optionsRaw = interaction.fields.getTextInputValue('clone_options').toLowerCase();
        const options    = parseOptions(optionsRaw);

        const member = interaction.guild
          ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null)
          : null;
        const premium = hasPremiumRole(member as GuildMember | null);

        const requestId = nanoid(8);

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
          logger.error(`[PREVIEW] Falha para ${sourceId}: ${err.message}`);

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
              '> O token fornecido e valido, mas essa conta nao tem acesso ao servidor.';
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
      }
    }
  } catch (err: any) {
    logger.error(`[INTERACTION] Erro nao tratado: ${err.message}`);
  }
}
