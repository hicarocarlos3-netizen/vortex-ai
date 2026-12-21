import { parseJson, toBool } from '../index.js';

const JSON_FIELDS = [
  'ai_channels',
  'ignored_channels',
  'bot_interop_channels',
  'allowed_bot_ids',
  'staff_role_ids',
  'ignored_role_ids',
  'automod_bad_words',
  'ticket_faq',
];

const BOOL_FIELDS = [
  'ai_enabled',
  'memory_enabled',
  'v_prefix_enabled',
  'bot_interop_enabled',
  'automod_enabled',
  'automod_spam',
  'automod_scam',
  'automod_profanity',
  'automod_invites',
  'automod_mentions',
  'automod_caps',
  'ticket_ai_enabled',
  'xp_enabled',
];

function hydrate(row) {
  if (!row) return null;
  const out = { ...row };
  for (const field of JSON_FIELDS) {
    out[field] = parseJson(row[field], []);
  }
  for (const field of BOOL_FIELDS) {
    out[field] = toBool(row[field]);
  }
  return out;
}

export class GuildRepository {
  constructor(db) {
    this.db = db;
    this.cache = new Map();
  }

  async ensure(guildId) {
    const id = String(guildId);
    if (this.cache.has(id)) return this.cache.get(id);

    let row = await this.db.get('SELECT * FROM guilds WHERE guild_id = $1', [id]);
    if (!row) {
      await this.db.query(
        'INSERT INTO guilds (guild_id) VALUES ($1) ON CONFLICT (guild_id) DO NOTHING',
        [id]
      );
      row = await this.db.get('SELECT * FROM guilds WHERE guild_id = $1', [id]);
    }
    const hydrated = hydrate(row);
    this.cache.set(id, hydrated);
    return hydrated;
  }

  async update(guildId, patch) {
    const id = String(guildId);
    await this.ensure(id);

    const allowed = new Set([
      ...JSON_FIELDS,
      ...BOOL_FIELDS,
      'ai_mode',
      'ai_personality',
      'ai_custom_prompt',
      'ai_chance',
      'ai_cooldown_sec',
      'memory_limit',
      'log_channel_id',
      'mod_log_channel_id',
      'welcome_channel_id',
      'ticket_log_channel_id',
      'ticket_category_id',
      'automod_action',
      'language',
    ]);

    const entries = Object.entries(patch).filter(([k]) => allowed.has(k));
    if (entries.length === 0) return this.ensure(id);

    const sets = [];
    const params = [];
    entries.forEach(([key, value], idx) => {
      sets.push(`${key} = $${idx + 1}`);
      if (JSON_FIELDS.includes(key)) {
        params.push(JSON.stringify(Array.isArray(value) ? value : []));
      } else if (BOOL_FIELDS.includes(key)) {
        params.push(Boolean(value));
      } else {
        params.push(value);
      }
    });

    params.push(id);
    await this.db.query(
      `UPDATE guilds SET ${sets.join(', ')}, updated_at = ${
        this.db.dialect === 'postgres' ? 'NOW()' : "datetime('now')"
      } WHERE guild_id = $${params.length}`,
      params
    );

    this.cache.delete(id);
    return this.ensure(id);
  }

  async toggleInList(guildId, field, value) {
    if (!JSON_FIELDS.includes(field)) {
      throw new Error(`Campo de lista inválido: ${field}`);
    }
    const settings = await this.ensure(guildId);
    const list = new Set(settings[field] || []);
    const item = String(value);
    let added;
    if (list.has(item)) {
      list.delete(item);
      added = false;
    } else {
      list.add(item);
      added = true;
    }
    const updated = await this.update(guildId, { [field]: [...list] });
    return { added, settings: updated };
  }

  invalidate(guildId) {
    if (guildId) this.cache.delete(String(guildId));
    else this.cache.clear();
  }
}
