import { ActivityType, Events } from 'discord.js';
import { env } from '../config/env.js';
import { syncApplicationOwners } from '../utils/permissions.js';
import { deploySlashCommands } from '../deploy-commands.js';

export function registerReadyEvent(client, ctx) {
  client.once(Events.ClientReady, async (readyClient) => {
    ctx.log.info(`✅ VØRTEX AI conectado como ${readyClient.user.tag} (${readyClient.guilds.cache.size} servidor(es)).`);
    await syncApplicationOwners(readyClient, ctx.log);

    const customPresence = await ctx.repos.botConfig.get('global.presenceText', null);
    readyClient.user.setPresence({
      activities: [{ name: customPresence || '/ajuda • @VØRTEX AI • comandos V', type: ActivityType.Watching }],
      status: 'online',
    });

    if (env.AUTO_DEPLOY_COMMANDS && env.DISCORD_TOKEN && env.DISCORD_CLIENT_ID) {
      await deploySlashCommands({
        token: env.DISCORD_TOKEN,
        clientId: env.DISCORD_CLIENT_ID,
        guildId: env.DISCORD_GUILD_ID || null,
        log: ctx.log,
      }).catch((err) => ctx.log.error('Falha no auto-deploy de comandos Slash', err));
    }
  });
}
