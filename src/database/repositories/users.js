import { parseJson } from '../index.js';

function hydrateUser(row) {
  if (!row) return null;
  return {
    ...row,
    xp: Number(row.xp ?? 0),
    level: Number(row.level ?? 1),
    coins: Number(row.coins ?? 0),
    reputation: Number(row.reputation ?? 0),
    messages_count: Number(row.messages_count ?? 0),
    quiz_wins: Number(row.quiz_wins ?? 0),
    achievements: parseJson(row.achievements, []),
    inventory: parseJson(row.inventory, []),
  };
}

export class UserRepository {
  constructor(db) {
    this.db = db;
  }

  async ensure(guildId, userId) {
    const gid = String(guildId);
    const uid = String(userId);
    let row = await this.db.get(
      'SELECT * FROM users WHERE guild_id = $1 AND user_id = $2',
      [gid, uid]
    );
    if (!row) {
      await this.db.query(
        'INSERT INTO users (guild_id, user_id) VALUES ($1, $2) ON CONFLICT (guild_id, user_id) DO NOTHING',
        [gid, uid]
      );
      row = await this.db.get(
        'SELECT * FROM users WHERE guild_id = $1 AND user_id = $2',
        [gid, uid]
      );
    }
    return hydrateUser(row);
  }

  async update(guildId, userId, patch) {
    const gid = String(guildId);
    const uid = String(userId);
    await this.ensure(gid, uid);

    const allowed = new Set([
      'xp',
      'level',
      'coins',
      'reputation',
      'messages_count',
      'quiz_wins',
      'last_daily',
      'last_rep_given',
      'achievements',
      'inventory',
      'personality',
      'bio',
      'title',
    ]);

    const entries = Object.entries(patch).filter(([k]) => allowed.has(k));
    if (entries.length === 0) return this.ensure(gid, uid);

    const sets = [];
    const params = [];
    entries.forEach(([key, value], idx) => {
      sets.push(`${key} = $${idx + 1}`);
      if (key === 'achievements' || key === 'inventory') {
        params.push(JSON.stringify(Array.isArray(value) ? value : []));
      } else {
        params.push(value);
      }
    });
    params.push(gid, uid);

    await this.db.query(
      `UPDATE users SET ${sets.join(', ')}, updated_at = ${
        this.db.dialect === 'postgres' ? 'NOW()' : "datetime('now')"
      } WHERE guild_id = $${params.length - 1} AND user_id = $${params.length}`,
      params
    );

    return this.ensure(gid, uid);
  }

  async getLeaderboard(guildId, by = 'xp', limit = 10) {
    const validCols = { xp: 'xp', coins: 'coins', reputation: 'reputation', messages: 'messages_count' };
    const col = validCols[by] || 'xp';
    const safeLimit = Math.max(1, Math.min(25, Number(limit) || 10));
    const rows = await this.db.all(
      `SELECT * FROM users WHERE guild_id = $1 ORDER BY ${col} DESC LIMIT $2`,
      [String(guildId), safeLimit]
    );
    return rows.map(hydrateUser);
  }

  async getRank(guildId, userId) {
    const user = await this.ensure(guildId, userId);
    const row = await this.db.get(
      'SELECT COUNT(*) AS higher FROM users WHERE guild_id = $1 AND xp > $2',
      [String(guildId), user.xp]
    );
    return Number(row?.higher ?? 0) + 1;
  }

  async countTotalUsers() {
    const row = await this.db.get('SELECT COUNT(DISTINCT user_id) AS cnt FROM users');
    return Number(row?.cnt ?? 0);
  }
}
