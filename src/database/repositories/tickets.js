import { toBool } from '../index.js';

function hydrateTicket(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    ai_paused: toBool(row.ai_paused),
    financial_flag: toBool(row.financial_flag),
  };
}

export class TicketRepository {
  constructor(db) {
    this.db = db;
  }

  async create({ guildId, channelId, ownerId, category = 'suporte', subject = 'Atendimento Geral', priority = 'normal', financialFlag = false }) {
    await this.db.query(
      `INSERT INTO tickets (guild_id, channel_id, owner_id, category, subject, priority, financial_flag)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [String(guildId), String(channelId), String(ownerId), category, subject, priority, Boolean(financialFlag)]
    );
    return this.getByChannel(channelId);
  }

  async getByChannel(channelId) {
    const row = await this.db.get('SELECT * FROM tickets WHERE channel_id = $1', [String(channelId)]);
    return hydrateTicket(row);
  }

  async getOpenByOwner(guildId, ownerId) {
    const rows = await this.db.all(
      "SELECT * FROM tickets WHERE guild_id = $1 AND owner_id = $2 AND status = 'open'",
      [String(guildId), String(ownerId)]
    );
    return rows.map(hydrateTicket);
  }

  async listOpenByGuild(guildId) {
    const rows = await this.db.all(
      "SELECT * FROM tickets WHERE guild_id = $1 AND status = 'open' ORDER BY id DESC",
      [String(guildId)]
    );
    return rows.map(hydrateTicket);
  }

  async update(ticketId, patch) {
    const allowed = new Set([
      'category',
      'subject',
      'priority',
      'status',
      'claimed_by',
      'ai_paused',
      'financial_flag',
      'summary',
      'closed_at',
    ]);
    const entries = Object.entries(patch).filter(([k]) => allowed.has(k));
    if (entries.length === 0) return null;

    const sets = [];
    const params = [];
    entries.forEach(([key, value], idx) => {
      sets.push(`${key} = $${idx + 1}`);
      if (key === 'ai_paused' || key === 'financial_flag') {
        params.push(Boolean(value));
      } else {
        params.push(value);
      }
    });
    params.push(Number(ticketId));

    await this.db.query(
      `UPDATE tickets SET ${sets.join(', ')} WHERE id = $${params.length}`,
      params
    );
    const row = await this.db.get('SELECT * FROM tickets WHERE id = $1', [Number(ticketId)]);
    return hydrateTicket(row);
  }

  async addMessage({ ticketId, authorId, authorTag, isBot = false, content }) {
    await this.db.query(
      `INSERT INTO ticket_messages (ticket_id, author_id, author_tag, is_bot, content)
       VALUES ($1, $2, $3, $4, $5)`,
      [Number(ticketId), String(authorId), String(authorTag), Boolean(isBot), String(content ?? '').slice(0, 4000)]
    );
  }

  async getMessages(ticketId, limit = 200) {
    const rows = await this.db.all(
      'SELECT * FROM ticket_messages WHERE ticket_id = $1 ORDER BY id ASC LIMIT $2',
      [Number(ticketId), Math.max(1, Math.min(500, Number(limit) || 200))]
    );
    return rows.map((r) => ({ ...r, is_bot: toBool(r.is_bot) }));
  }

  async countStats(guildId = null) {
    if (guildId) {
      const row = await this.db.get(
        "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_cnt FROM tickets WHERE guild_id = $1",
        [String(guildId)]
      );
      return { total: Number(row?.total ?? 0), open: Number(row?.open_cnt ?? 0) };
    }
    const row = await this.db.get(
      "SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open_cnt FROM tickets"
    );
    return { total: Number(row?.total ?? 0), open: Number(row?.open_cnt ?? 0) };
  }
}
