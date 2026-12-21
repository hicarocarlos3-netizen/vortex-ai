import { toBool } from '../index.js';

export class ModerationRepository {
  constructor(db) {
    this.db = db;
  }

  async addWarning({ guildId, userId, moderatorId, reason }) {
    await this.db.query(
      `INSERT INTO warnings (guild_id, user_id, moderator_id, reason, active)
       VALUES ($1, $2, $3, $4, TRUE)`,
      [String(guildId), String(userId), String(moderatorId), String(reason || 'Sem motivo informado').slice(0, 500)]
    );
    const active = await this.getWarnings(guildId, userId, true);
    return active[0] ?? null;
  }

  async getWarnings(guildId, userId, onlyActive = true) {
    const sql = onlyActive
      ? 'SELECT * FROM warnings WHERE guild_id = $1 AND user_id = $2 AND active = $3 ORDER BY id DESC'
      : 'SELECT * FROM warnings WHERE guild_id = $1 AND user_id = $2 ORDER BY id DESC';
    const params = onlyActive ? [String(guildId), String(userId), true] : [String(guildId), String(userId)];
    const rows = await this.db.all(sql, params);
    return rows.map((r) => ({ ...r, active: toBool(r.active) }));
  }

  async clearWarnings(guildId, userId) {
    const res = await this.db.query(
      'UPDATE warnings SET active = $1 WHERE guild_id = $2 AND user_id = $3 AND active = $4',
      [false, String(guildId), String(userId), true]
    );
    return res.rowCount;
  }

  async addCase({ guildId, action, userId, moderatorId, reason, durationMs = null }) {
    const row = await this.db.get(
      'SELECT COALESCE(MAX(case_number), 0) AS max_case FROM mod_cases WHERE guild_id = $1',
      [String(guildId)]
    );
    const caseNumber = Number(row?.max_case ?? 0) + 1;
    await this.db.query(
      `INSERT INTO mod_cases (guild_id, case_number, action, user_id, moderator_id, reason, duration_ms)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        String(guildId),
        caseNumber,
        action,
        String(userId),
        String(moderatorId),
        String(reason || 'Sem motivo informado').slice(0, 500),
        durationMs,
      ]
    );
    return {
      guildId: String(guildId),
      caseNumber,
      action,
      userId: String(userId),
      moderatorId: String(moderatorId),
      reason: String(reason || 'Sem motivo informado').slice(0, 500),
      durationMs,
    };
  }

  async getRecentCases(guildId, limit = 10) {
    return this.db.all(
      'SELECT * FROM mod_cases WHERE guild_id = $1 ORDER BY case_number DESC LIMIT $2',
      [String(guildId), Math.max(1, Math.min(50, Number(limit) || 10))]
    );
  }
}
