import { ACHIEVEMENTS } from '../../config/constants.js';
import { rateLimiter } from '../../utils/rateLimit.js';

export function xpRequiredForLevel(level) {
  const lvl = Math.max(1, Number(level) || 1);
  return 100 * (lvl - 1) * (lvl - 1);
}

export function levelFromXp(xp) {
  const safeXp = Math.max(0, Number(xp) || 0);
  return Math.floor(Math.sqrt(safeXp / 100)) + 1;
}

export function checkNewAchievements(user) {
  const owned = new Set(user.achievements || []);
  const unlocked = [];
  for (const ach of ACHIEVEMENTS) {
    if (!owned.has(ach.id) && ach.check(user)) {
      owned.add(ach.id);
      unlocked.push(ach);
    }
  }
  return { achievements: [...owned], unlocked };
}

export class XPService {
  constructor(repos) {
    this.repos = repos;
  }

  async awardMessageXp(guildId, userId, now = Date.now()) {
    const user = await this.repos.users.ensure(guildId, userId);
    const messagesCount = user.messages_count + 1;

    // Cooldown of 45s per user for XP gain to prevent farming
    const allowed = rateLimiter.check(`xp:${guildId}:${userId}`, 1, 45_000, now).allowed;
    if (!allowed) {
      await this.repos.users.update(guildId, userId, { messages_count: messagesCount });
      return { leveledUp: false, unlocked: [], xpGained: 0 };
    }

    const xpGained = 15 + Math.floor(Math.random() * 11); // 15-25 XP
    const coinsGained = 3 + Math.floor(Math.random() * 5); // 3-7 coins
    const newXp = user.xp + xpGained;
    const newCoins = user.coins + coinsGained;
    const newLevel = levelFromXp(newXp);
    const leveledUp = newLevel > user.level;

    const preview = {
      ...user,
      xp: newXp,
      level: newLevel,
      coins: newCoins,
      messages_count: messagesCount,
    };
    const { achievements, unlocked } = checkNewAchievements(preview);

    const updated = await this.repos.users.update(guildId, userId, {
      xp: newXp,
      level: newLevel,
      coins: newCoins,
      messages_count: messagesCount,
      achievements,
    });

    return { user: updated, leveledUp, oldLevel: user.level, newLevel, xpGained, coinsGained, unlocked };
  }

  async grantXp(guildId, userId, amount) {
    const user = await this.repos.users.ensure(guildId, userId);
    const newXp = Math.max(0, user.xp + Number(amount || 0));
    const newLevel = levelFromXp(newXp);
    const { achievements, unlocked } = checkNewAchievements({ ...user, xp: newXp, level: newLevel });
    const updated = await this.repos.users.update(guildId, userId, {
      xp: newXp,
      level: newLevel,
      achievements,
    });
    return { user: updated, leveledUp: newLevel > user.level, newLevel, unlocked };
  }
}
