import { GuildRepository } from './guilds.js';
import { MemoryRepository } from './memory.js';
import { UserRepository } from './users.js';
import { TicketRepository } from './tickets.js';
import { ModerationRepository } from './moderation.js';
import { CommunityRepository } from './community.js';
import { BotConfigRepository } from './botConfig.js';
import { AnalyticsRepository } from './analytics.js';

export function createRepositories(db) {
  return {
    guilds: new GuildRepository(db),
    memory: new MemoryRepository(db),
    users: new UserRepository(db),
    tickets: new TicketRepository(db),
    moderation: new ModerationRepository(db),
    community: new CommunityRepository(db),
    botConfig: new BotConfigRepository(db),
    analytics: new AnalyticsRepository(db),
  };
}
