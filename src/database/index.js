import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { env } from '../config/env.js';
import { getSchemaStatements } from './schema.js';
import { logger } from '../utils/logger.js';

const { Pool } = pg;

function convertPgParamsToSqlite(sql) {
  return sql.replace(/\$\d+/g, '?');
}

function normalizeParam(val) {
  if (val === undefined) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  return val;
}

class PostgresAdapter {
  constructor(config, log) {
    this.dialect = 'postgres';
    this.log = log;
    this.pool = new Pool({
      connectionString: config.connectionString,
      ssl: config.ssl ? { rejectUnauthorized: false } : false,
      max: 15,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    this.pool.on('error', (err) => {
      this.log.error('Erro inesperado no pool PostgreSQL', err);
    });
  }

  async init() {
    await this.pool.query('SELECT 1');
    const statements = getSchemaStatements('postgres');
    for (const stmt of statements) {
      await this.pool.query(stmt);
    }
    this.log.info('Banco PostgreSQL conectado e migrações aplicadas.');
  }

  async query(sql, params = []) {
    const res = await this.pool.query(sql, params);
    return {
      rows: res.rows,
      rowCount: res.rowCount ?? 0,
    };
  }

  async get(sql, params = []) {
    const res = await this.query(sql, params);
    return res.rows[0] ?? null;
  }

  async all(sql, params = []) {
    const res = await this.query(sql, params);
    return res.rows;
  }

  async ping() {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async close() {
    await this.pool.end();
  }
}

class SqliteAdapter {
  constructor(sqlitePath, log) {
    this.dialect = 'sqlite';
    this.sqlitePath = sqlitePath;
    this.log = log;
    this.db = null;
    this.driver = null;
  }

  async init() {
    if (this.sqlitePath !== ':memory:') {
      const dir = path.dirname(path.resolve(this.sqlitePath));
      fs.mkdirSync(dir, { recursive: true });
    }

    try {
      const better = await import('better-sqlite3');
      const BetterSqlite3 = better.default;
      this.db = new BetterSqlite3(this.sqlitePath);
      this.driver = 'better-sqlite3';
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('foreign_keys = ON');
    } catch {
      const { DatabaseSync } = await import('node:sqlite');
      this.db = new DatabaseSync(this.sqlitePath);
      this.driver = 'node:sqlite';
      this.db.exec('PRAGMA journal_mode = WAL;');
      this.db.exec('PRAGMA foreign_keys = ON;');
    }

    const statements = getSchemaStatements('sqlite');
    for (const stmt of statements) {
      this.db.exec(stmt);
    }
    this.log.info(`Banco SQLite conectado (${this.driver}) em "${this.sqlitePath}".`);
  }

  async query(sql, params = []) {
    const liteSql = convertPgParamsToSqlite(sql);
    const liteParams = params.map(normalizeParam);
    const stmt = this.db.prepare(liteSql);
    const trimmed = liteSql.trim().toUpperCase();
    const returnsRows =
      trimmed.startsWith('SELECT') ||
      trimmed.startsWith('WITH') ||
      trimmed.includes('RETURNING ');

    if (returnsRows) {
      const rows = stmt.all(...liteParams);
      return { rows, rowCount: rows.length };
    }
    const info = stmt.run(...liteParams);
    return {
      rows: [],
      rowCount: Number(info.changes ?? 0),
      lastInsertRowid: info.lastInsertRowid !== undefined ? Number(info.lastInsertRowid) : null,
    };
  }

  async get(sql, params = []) {
    const res = await this.query(sql, params);
    return res.rows[0] ?? null;
  }

  async all(sql, params = []) {
    const res = await this.query(sql, params);
    return res.rows;
  }

  async ping() {
    try {
      this.db.prepare('SELECT 1').get();
      return true;
    } catch {
      return false;
    }
  }

  async close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

export async function createDatabase(options = {}) {
  const log = (options.logger ?? logger).child('db');
  const clientType = options.client ?? env.DB_CLIENT;
  const connectionString = options.databaseUrl ?? env.DATABASE_URL;
  const ssl = options.ssl ?? env.DATABASE_SSL;
  const sqlitePath = options.sqlitePath ?? env.SQLITE_PATH;

  if (clientType === 'postgres' && connectionString) {
    const adapter = new PostgresAdapter({ connectionString, ssl }, log);
    try {
      await adapter.init();
      return adapter;
    } catch (err) {
      if (options.allowFallback) {
        log.warn('Falha ao conectar no PostgreSQL; usando fallback SQLite local.', err.message);
        const fallback = new SqliteAdapter(sqlitePath, log);
        await fallback.init();
        return fallback;
      }
      throw err;
    }
  }

  const adapter = new SqliteAdapter(sqlitePath, log);
  await adapter.init();
  return adapter;
}

export function toBool(val) {
  return val === true || val === 1 || val === '1' || val === 't' || val === 'true';
}

export function parseJson(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
