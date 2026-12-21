import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { AIEngine } from './ai/engine.js';
import { loadAllCommands } from './commands/registry.js';
import { env } from './config/env.js';
import { createDatabase } from './database/index.js';
import { createRepositories } from './database/repositories/index.js';
import { registerAllEvents } from './events/index.js';
import { IntegrationManager } from './integrations/manager.js';
import { EconomyService } from './systems/community/economy.js';
import { GameManager } from './systems/community/games.js';
import { QuizManager } from './systems/community/quizzes.js';
import { XPService } from './systems/community/xp.js';
import { FunEngine } from './systems/fun/engine.js';
import { ModerationService } from './systems/moderation/service.js';
import { OwnerService } from './systems/owner/service.js';
import { TicketService } from './systems/tickets/service.js';
import { installProcessGuards } from './utils/errors.js';
import { startHealthServer } from './utils/healthServer.js';
import { logger } from './utils/logger.js';
import { rateLimiter } from './utils/rateLimit.js';

installProcessGuards(logger);

export function createDiscordClient() {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.DirectMessages,
    ],
    partials: [Partials.Channel, Partials.Message, Partials.GuildMember],
    allowedMentions: {
      parse: ['users'],
      repliedUser: false,
    },
  });
}

async function bootstrap() {
  if (!env.DISCORD_TOKEN) {
    logger.error(
      'DISCORD_TOKEN não definido! Copie .env.example para .env, preencha DISCORD_TOKEN, DISCORD_CLIENT_ID e uma chave de IA (OPENAI_API_KEY / GEMINI_API_KEY / GROQ_API_KEY / ANTHROPIC_API_KEY).'
    );
    process.exit(1);
  }

  logger.info('Iniciando VØRTEX AI...');

  const db = await createDatabase({ allowFallback: env.NODE_ENV !== 'production' });
  const repos = createRepositories(db);
  const client = createDiscordClient();

  const aiEngine = new AIEngine({ repos, log: logger });
  const integrationManager = new IntegrationManager(repos, env);
  const xpService = new XPService(repos);
  const economyService = new EconomyService(repos, xpService);
  const quizManager = new QuizManager(repos, xpService);
  const gameManager = new GameManager();
  const funEngine = new FunEngine({ repos, quizManager });
  const ticketService = new TicketService({ repos, aiEngine, log: logger });
  const modService = new ModerationService({ repos, log: logger });
  const commands = loadAllCommands();

  let healthServer = null;
  let shuttingDown = false;

  const gracefulShutdown = async (signal = 'SIGTERM', exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.warn(`Encerrando VØRTEX AI (${signal})...`);
    try {
      clearInterval(cleanupTimer);
      healthServer?.close();
      client.destroy();
      await db.close();
      logger.info('Encerramento limpo concluído.');
    } catch (err) {
      logger.error('Erro durante encerramento', err);
    } finally {
      process.exit(exitCode);
    }
  };

  const ownerService = new OwnerService({
    repos,
    aiEngine,
    integrationManager,
    client,
    log: logger,
    shutdownFn: gracefulShutdown,
  });

  const ctx = {
    log: logger,
    db,
    repos,
    client,
    commands,
    aiEngine,
    integrationManager,
    xpService,
    economyService,
    quizManager,
    gameManager,
    funEngine,
    ticketService,
    modService,
    ownerService,
  };

  // Connection lifecycle logs (automatic reconnect is handled by discord.js Gateway)
  client.on('shardReconnecting', (id) => logger.warn(`Shard #${id} reconectando ao Discord...`));
  client.on('shardResume', (id) => logger.info(`Shard #${id} reconectado com sucesso.`));
  client.on('shardError', (err, id) => logger.error(`Erro no shard #${id}`, err));
  client.on('error', (err) => logger.error('Erro no client Discord.js', err));
  client.on('warn', (msg) => logger.warn('Aviso Discord.js', msg));

  registerAllEvents(client, ctx);

  // Periodic memory/cache cleanup every 5 minutes
  const cleanupTimer = setInterval(() => {
    rateLimiter.cleanup();
    modService.detector.cleanup();
  }, 5 * 60_000);
  cleanupTimer.unref?.();

  healthServer = startHealthServer({
    client,
    db,
    analytics: repos.analytics,
    log: logger,
  });

  process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));

  logger.info(`Comandos Slash carregados: ${commands.list.length}`);
  await client.login(env.DISCORD_TOKEN);
}

bootstrap().catch((err) => {
  logger.error('Falha crítica ao iniciar o VØRTEX AI', err);
  process.exit(1);
});
