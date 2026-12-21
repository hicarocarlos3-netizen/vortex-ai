import { REST, Routes } from 'discord.js';
import { pathToFileURL } from 'node:url';
import { serializeCommandsJson } from './commands/registry.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';

export async function deploySlashCommands({ token, clientId, guildId = null, log = logger }) {
  if (!token || !clientId) {
    throw new Error('Defina DISCORD_TOKEN e DISCORD_CLIENT_ID no arquivo .env para registrar os comandos Slash.');
  }

  const body = serializeCommandsJson();
  const rest = new REST({ version: '10' }).setToken(token);

  if (guildId) {
    log.info(`Registrando ${body.length} comandos Slash no servidor ${guildId}...`);
    const data = await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body });
    log.info(`✅ ${data.length} comandos registrados no servidor ${guildId}!`);
    return data;
  }

  log.info(`Registrando ${body.length} comandos Slash globalmente...`);
  const data = await rest.put(Routes.applicationCommands(clientId), { body });
  log.info(`✅ ${data.length} comandos registrados globalmente! (Pode levar até alguns minutos para propagar.)`);
  return data;
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  const guildOnly = process.argv.includes('--guild');
  deploySlashCommands({
    token: env.DISCORD_TOKEN,
    clientId: env.DISCORD_CLIENT_ID,
    guildId: guildOnly ? env.DISCORD_GUILD_ID : null,
  }).catch((err) => {
    logger.error('Erro ao registrar comandos Slash', err);
    process.exit(1);
  });
}
