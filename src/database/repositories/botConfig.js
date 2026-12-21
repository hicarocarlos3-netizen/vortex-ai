import { decryptSecret, encryptSecret } from '../../config/crypto.js';
import { parseJson, toBool } from '../index.js';

export class BotConfigRepository {
  constructor(db) {
    this.db = db;
  }

  async get(key, fallback = null) {
    const row = await this.db.get('SELECT value FROM bot_config WHERE key = $1', [String(key)]);
    if (!row) return fallback;
    return parseJson(row.value, row.value);
  }

  async set(key, value) {
    const serialized = typeof value === 'string' ? JSON.stringify(value) : JSON.stringify(value);
    await this.db.query(
      `INSERT INTO bot_config (key, value)
       VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = ${
         this.db.dialect === 'postgres' ? 'NOW()' : "datetime('now')"
       }`,
      [String(key), serialized]
    );
  }

  async getAll() {
    const rows = await this.db.all('SELECT key, value, updated_at FROM bot_config ORDER BY key ASC');
    const out = {};
    for (const row of rows) {
      out[row.key] = parseJson(row.value, row.value);
    }
    return out;
  }

  async setIntegration({ id, name, enabled = true, apiKey = null, config = {} }) {
    const existing = await this.getIntegration(id, true);
    const encryptedKey =
      apiKey !== null && apiKey !== undefined
        ? encryptSecret(apiKey)
        : existing?.encrypted_key || '';

    await this.db.query(
      `INSERT INTO integrations (id, name, enabled, encrypted_key, config)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE SET
         name = $2,
         enabled = $3,
         encrypted_key = $4,
         config = $5,
         updated_at = ${this.db.dialect === 'postgres' ? 'NOW()' : "datetime('now')"}`,
      [String(id), String(name || existing?.name || id), Boolean(enabled), encryptedKey, JSON.stringify(config || existing?.config || {})]
    );
    return this.getIntegration(id, false);
  }

  async getIntegration(id, includeEncrypted = false) {
    const row = await this.db.get('SELECT * FROM integrations WHERE id = $1', [String(id)]);
    if (!row) return null;
    const base = {
      id: row.id,
      name: row.name,
      enabled: toBool(row.enabled),
      hasKey: Boolean(row.encrypted_key),
      config: parseJson(row.config, {}),
      updated_at: row.updated_at,
    };
    if (includeEncrypted) {
      base.encrypted_key = row.encrypted_key;
    }
    return base;
  }

  async getIntegrationApiKey(id) {
    const row = await this.db.get('SELECT encrypted_key FROM integrations WHERE id = $1', [String(id)]);
    if (!row?.encrypted_key) return '';
    try {
      return decryptSecret(row.encrypted_key);
    } catch {
      return '';
    }
  }

  async listIntegrations() {
    const rows = await this.db.all('SELECT * FROM integrations ORDER BY id ASC');
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      enabled: toBool(row.enabled),
      hasKey: Boolean(row.encrypted_key),
      config: parseJson(row.config, {}),
      updated_at: row.updated_at,
    }));
  }

  async addBlacklist({ targetId, targetType = 'user', reason = '', addedBy }) {
    await this.db.query(
      `INSERT INTO blacklist (target_id, target_type, reason, added_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (target_id) DO UPDATE SET target_type = $2, reason = $3, added_by = $4`,
      [String(targetId), targetType, String(reason).slice(0, 300), String(addedBy)]
    );
  }

  async removeBlacklist(targetId) {
    const res = await this.db.query('DELETE FROM blacklist WHERE target_id = $1', [String(targetId)]);
    return res.rowCount > 0;
  }

  async isBlacklisted(targetId) {
    const row = await this.db.get('SELECT * FROM blacklist WHERE target_id = $1', [String(targetId)]);
    return row ?? null;
  }

  async listBlacklist() {
    return this.db.all('SELECT * FROM blacklist ORDER BY created_at DESC LIMIT 50');
  }
}
