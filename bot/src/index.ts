import { Client, Events, GatewayIntentBits, BaseInteraction } from 'discord.js';
import { ENV } from './config/env';
import { logger } from './utils/logger';
import { initQueue } from './utils/queue';
import { initAdminLogger, logFatalError } from './utils/adminLogger';
import { initDelivery, handlePaymentApproved } from './utils/delivery';
import { initRepost } from './utils/repost';
import readyEvent from './events/ready';
import { handleInteraction } from './events/interactionCreate';
import welcomeEvent from './events/guildMemberAdd';
import { blacklistCommand } from './commands/blacklist';
import { cloneCommand } from './commands/clone';
import { historyCommand } from './commands/history';
import { setupPanelCommand } from './commands/setupPanel';
import { cloneStatusCommand } from './commands/cloneStatus';
import { vendasCommand, ALL_VENDAS_COMMANDS, VENDAS_COMMAND_MAP } from './commands/vendas';
import { ticketCommand } from './commands/ticket';
import { saldoCommand, recargaCommand, addSaldoCommand } from './commands/saldo';
import { cupomCommand } from './commands/cupom';
import { estatisticasCommand } from './commands/estatisticas';
import { ALL_MOD_COMMANDS } from './commands/mod';
import { configCommand } from './commands/config';
import { editarCommand } from './commands/editar';
import { solicitarEstoqueCommand } from './commands/solicitarEstoque';
import { initBotLogs } from './utils/botLogs';

async function startBot() {
  if (!ENV.DISCORD_BOT_TOKEN) {
    logger.error('[BOT] DISCORD_BOT_TOKEN nao configurado. Verifique o arquivo .env.');
    return;
  }

  logger.info('[BOT] Iniciando HOTH CLONER BOT...');

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.DirectMessages,
      GatewayIntentBits.GuildMembers,
    ],
  });

  initQueue(client);
  initAdminLogger(client);
  initDelivery(client);
  initRepost(client);
  initBotLogs(client);

  // Polling: verifica pagamentos pendentes confirmados a cada 10s
  setInterval(async () => {
    try {
      const { checkApprovedPayments } = await import('./utils/paymentPoller.js');
      await checkApprovedPayments();
    } catch {/* ignore */}
  }, 10_000);

  const commands = [
    cloneCommand.data.toJSON(),
    historyCommand.data.toJSON(),
    setupPanelCommand.data.toJSON(),
    cloneStatusCommand.data.toJSON(),
    blacklistCommand.data.toJSON(),
    ticketCommand.data.toJSON(),
    saldoCommand.data.toJSON(),
    recargaCommand.data.toJSON(),
    addSaldoCommand.data.toJSON(),
    cupomCommand.data.toJSON(),
    estatisticasCommand.data.toJSON(),
    ...ALL_MOD_COMMANDS.map(c => c.data.toJSON()),
    configCommand.data.toJSON(),
    editarCommand.data.toJSON(),
    solicitarEstoqueCommand.data.toJSON(),
    ...ALL_VENDAS_COMMANDS.map(c => c.data.toJSON()),
  ];

  // Single ClientReady handler — registers slash commands then logs success
  client.once(Events.ClientReady, (c: Client) =>
    readyEvent.execute(c, commands, ENV.DISCORD_BOT_TOKEN),
  );

  // All slash commands, buttons and modals
  client.on(Events.InteractionCreate, (interaction: BaseInteraction) =>
    handleInteraction(interaction),
  );

  // Welcome — new member joined
  client.on('guildMemberAdd', (member: any) => welcomeEvent.execute(member));

  // Member left — log de saída
  client.on('guildMemberRemove', async (member: any) => {
    const { default: memberRemoveEvent } = await import('./events/guildMemberRemove.js');
    memberRemoveEvent.execute(member);
  });

  // Message deleted/edited — logs de mensagens
  client.on('messageDelete', async (message: any) => {
    const { handleMessageDelete } = await import('./events/messageEvents.js');
    handleMessageDelete(message);
  });
  client.on('messageUpdate', async (oldMessage: any, newMessage: any) => {
    const { handleMessageUpdate } = await import('./events/messageEvents.js');
    handleMessageUpdate(oldMessage, newMessage);
  });

  // Captura erros não tratados
  process.on('uncaughtException', (err) => {
    logger.error(`[FATAL] Uncaught: ${err.message}`);
    logFatalError(err);
  });
  process.on('unhandledRejection', (reason: any) => {
    const err = reason instanceof Error ? reason : new Error(String(reason));
    logger.error(`[FATAL] Unhandled rejection: ${err.message}`);
    logFatalError(err);
  });

  await client.login(ENV.DISCORD_BOT_TOKEN);
}

startBot().catch((err) => {
  logger.error(`[BOT] Erro fatal na inicializacao: ${err.message}`);
});
