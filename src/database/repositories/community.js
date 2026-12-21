import { parseJson, toBool } from '../index.js';

function hydratePoll(row) {
  if (!row) return null;
  return {
    ...row,
    id: Number(row.id),
    options: parseJson(row.options, []),
    closed: toBool(row.closed),
  };
}

export class CommunityRepository {
  constructor(db) {
    this.db = db;
  }

  async createPoll({ guildId, channelId, messageId = null, creatorId, question, options, endsAt = null }) {
    await this.db.query(
      `INSERT INTO polls (guild_id, channel_id, message_id, creator_id, question, options, ends_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        String(guildId),
        String(channelId),
        messageId ? String(messageId) : null,
        String(creatorId),
        String(question).slice(0, 300),
        JSON.stringify(options.slice(0, 10)),
        endsAt,
      ]
    );
    if (messageId) return this.getPollByMessage(messageId);
    const row = await this.db.get(
      'SELECT * FROM polls WHERE guild_id = $1 AND channel_id = $2 ORDER BY id DESC LIMIT 1',
      [String(guildId), String(channelId)]
    );
    return hydratePoll(row);
  }

  async attachPollMessage(pollId, messageId) {
    await this.db.query('UPDATE polls SET message_id = $1 WHERE id = $2', [String(messageId), Number(pollId)]);
  }

  async getPollById(pollId) {
    const row = await this.db.get('SELECT * FROM polls WHERE id = $1', [Number(pollId)]);
    return hydratePoll(row);
  }

  async getPollByMessage(messageId) {
    const row = await this.db.get('SELECT * FROM polls WHERE message_id = $1', [String(messageId)]);
    return hydratePoll(row);
  }

  async votePoll(pollId, userId, optionIndex) {
    await this.db.query(
      `INSERT INTO poll_votes (poll_id, user_id, option_index)
       VALUES ($1, $2, $3)
       ON CONFLICT (poll_id, user_id) DO UPDATE SET option_index = $3`,
      [Number(pollId), String(userId), Number(optionIndex)]
    );
    return this.getPollResults(pollId);
  }

  async getPollResults(pollId) {
    const poll = await this.getPollById(pollId);
    if (!poll) return null;
    const votes = await this.db.all(
      'SELECT option_index, COUNT(*) AS cnt FROM poll_votes WHERE poll_id = $1 GROUP BY option_index',
      [Number(pollId)]
    );
    const counts = poll.options.map(() => 0);
    for (const row of votes) {
      const idx = Number(row.option_index);
      if (idx >= 0 && idx < counts.length) {
        counts[idx] = Number(row.cnt);
      }
    }
    const total = counts.reduce((a, b) => a + b, 0);
    return { poll, counts, total };
  }

  async closePoll(pollId) {
    await this.db.query('UPDATE polls SET closed = $1 WHERE id = $2', [true, Number(pollId)]);
    return this.getPollResults(pollId);
  }
}
