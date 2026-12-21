export class MemoryRepository {
  constructor(db) {
    this.db = db;
  }

  async addMessage({ guildId, channelId, userId, role, authorName = '', content }) {
    const clean = String(content ?? '').slice(0, 4000);
    if (!clean.trim()) return;
    await this.db.query(
      `INSERT INTO conversation_memory (guild_id, channel_id, user_id, role, author_name, content)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [String(guildId || 'dm'), String(channelId), String(userId || 'system'), role, authorName, clean]
    );
  }

  async getRecent(channelId, limit = 18) {
    const safeLimit = Math.max(1, Math.min(60, Number(limit) || 18));
    const rows = await this.db.all(
      `SELECT id, user_id, role, author_name, content, created_at
       FROM conversation_memory
       WHERE channel_id = $1
       ORDER BY id DESC
       LIMIT $2`,
      [String(channelId), safeLimit]
    );
    return rows.reverse();
  }

  async countChannel(channelId) {
    const row = await this.db.get(
      'SELECT COUNT(*) AS cnt FROM conversation_memory WHERE channel_id = $1',
      [String(channelId)]
    );
    return Number(row?.cnt ?? 0);
  }

  async pruneChannel(channelId, keepLatest = 40) {
    const rows = await this.db.all(
      `SELECT id FROM conversation_memory
       WHERE channel_id = $1
       ORDER BY id DESC
       LIMIT $2`,
      [String(channelId), keepLatest]
    );
    if (rows.length === 0) return 0;
    const minId = Math.min(...rows.map((r) => Number(r.id)));
    const res = await this.db.query(
      'DELETE FROM conversation_memory WHERE channel_id = $1 AND id < $2',
      [String(channelId), minId]
    );
    return res.rowCount;
  }

  async clearChannel(channelId) {
    const res = await this.db.query(
      'DELETE FROM conversation_memory WHERE channel_id = $1',
      [String(channelId)]
    );
    await this.db.query('DELETE FROM channel_summaries WHERE channel_id = $1', [String(channelId)]);
    return res.rowCount;
  }

  async clearGuild(guildId) {
    const res = await this.db.query(
      'DELETE FROM conversation_memory WHERE guild_id = $1',
      [String(guildId)]
    );
    await this.db.query('DELETE FROM channel_summaries WHERE guild_id = $1', [String(guildId)]);
    return res.rowCount;
  }

  async getSummary(channelId) {
    const row = await this.db.get(
      'SELECT summary FROM channel_summaries WHERE channel_id = $1',
      [String(channelId)]
    );
    return row?.summary || '';
  }

  async setSummary(guildId, channelId, summary) {
    await this.db.query(
      `INSERT INTO channel_summaries (channel_id, guild_id, summary)
       VALUES ($1, $2, $3)
       ON CONFLICT (channel_id) DO UPDATE SET summary = $3, updated_at = ${
         this.db.dialect === 'postgres' ? 'NOW()' : "datetime('now')"
       }`,
      [String(channelId), String(guildId || 'dm'), String(summary ?? '').slice(0, 3000)]
    );
  }
}
