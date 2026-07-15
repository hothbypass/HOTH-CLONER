import { Client, Events, REST, Routes, RESTPostAPIApplicationCommandsJSONBody } from 'discord.js';
import { logger } from '../utils/logger';
import { ENV } from '../config/env';
import { logBotOnline } from '../utils/adminLogger';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client: Client, commands: RESTPostAPIApplicationCommandsJSONBody[], token: string) {
    logger.success(`Bot pronto e online! Autenticado como ${client.user?.tag}`);

    // Admin log — bot online
    logBotOnline(client.user?.tag ?? 'unknown', client.guilds.cache.size);

    const appId = client.application?.id;
    if (!appId) {
      logger.warn('[BOT] Application ID nao encontrado. Slash commands nao serao registrados.');
      return;
    }

    const rest = new REST({ version: '10' }).setToken(token);
    logger.info(`[BOT] Total de ${commands.length} comandos para registrar: ${commands.map((c: any) => c.name).join(', ')}`);

    try {
      const guildIds = ENV.DISCORD_GUILD_IDS;

      if (guildIds.length > 0) {
        logger.info(`[BOT] Registrando em ${guildIds.length} servidor(es)...`);
        for (const guildId of guildIds) {
          try {
            const result = await rest.put(Routes.applicationGuildCommands(appId, guildId), { body: commands }) as any[];
            logger.success(`[BOT] ${result.length} comandos registrados no servidor ${guildId}`);
          } catch (err: any) {
            logger.error(`[BOT] FALHA no registro guild ${guildId}: ${err.message}`);
            if (err.rawError) logger.error(`[BOT] Detalhes: ${JSON.stringify(err.rawError).slice(0, 500)}`);
          }
        }
      }

      // Registro global em paralelo
      logger.info('[BOT] Registrando slash commands globais em segundo plano...');
      rest.put(Routes.applicationCommands(appId), { body: commands })
        .then((r: any) => logger.success(`[BOT] ${Array.isArray(r) ? r.length : '?'} comandos globais registrados.`))
        .catch((err: any) => {
          logger.warn(`[BOT] Falha no registro global: ${err.message}`);
          if (err.rawError) logger.error(`[BOT] Detalhes: ${JSON.stringify(err.rawError).slice(0, 500)}`);
        });

    } catch (error: any) {
      logger.warn(`[BOT] Falha ao registrar slash commands: ${error.message}`);
    }
  },
};
