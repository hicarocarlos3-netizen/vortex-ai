export class AnalyticsRepository {
  constructor(db) {
    this.db = db;
  }

  async track(eventType, { guildId = null, userId = null, meta = {} } = {}) {
    try {
      await this.db.query(
        `INSERT INTO analytics_events (guild_id, user_id, event_type, meta)
         VALUES ($1, $2, $3, $4)`,
        [guildId ? String(guildId) : null, userId ? String(userId) : null, String(eventType), JSON.stringify(meta || {})]
      );
    } catch {
      // Analytics must never break user flows
    }
  }

  async getGlobalStats() {
    const rows = await this.db.all(
      'SELECT event_type, COUNT(*) AS cnt FROM analytics_events GROUP BY event_type'
    );
    const out = {};
    for (const row of rows) {
      out[row.event_type] = Number(row.cnt ?? 0);
    }
    return out;
  }

  async getGuildStats(guildId) {
    const rows = await this.db.all(
      'SELECT event_type, COUNT(*) AS cnt FROM analytics_events WHERE guild_id = $1 GROUP BY event_type',
      [String(guildId)]
    );
    const out = {};
    for (const row of rows) {
      out[row.event_type] = Number(row.cnt ?? 0);
    }
    return out;
  }
}
