import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const MAX_LOG_BYTES = 5 * 1024 * 1024;

function ensureDir(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    // Ignore if filesystem is read-only; console logging still works
  }
}

function rotateIfNeeded(filePath) {
  try {
    if (!fs.existsSync(filePath)) return;
    const stat = fs.statSync(filePath);
    if (stat.size >= MAX_LOG_BYTES) {
      const backup = `${filePath}.1`;
      if (fs.existsSync(backup)) fs.unlinkSync(backup);
      fs.renameSync(filePath, backup);
    }
  } catch {
    // Non-fatal
  }
}

export class Logger {
  constructor(scope = 'vortex', options = {}) {
    this.scope = scope;
    this.level = LEVELS[options.level ?? env.LOG_LEVEL] ?? LEVELS.info;
    this.logDir = options.logDir ?? env.LOG_DIR;
    this.enableFile = options.enableFile ?? env.NODE_ENV !== 'test';
    if (this.enableFile) {
      ensureDir(this.logDir);
    }
  }

  child(subScope) {
    return new Logger(`${this.scope}:${subScope}`, {
      level: Object.keys(LEVELS).find((k) => LEVELS[k] === this.level),
      logDir: this.logDir,
      enableFile: this.enableFile,
    });
  }

  write(levelName, message, meta) {
    const levelVal = LEVELS[levelName] ?? LEVELS.info;
    if (levelVal < this.level) return;

    const ts = new Date().toISOString();
    const metaStr =
      meta === undefined
        ? ''
        : ` ${typeof meta === 'string' ? meta : safeStringify(meta)}`;
    const line = `[${ts}] [${levelName.toUpperCase()}] [${this.scope}] ${message}${metaStr}`;

    if (levelName === 'error') {
      console.error(line);
    } else if (levelName === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }

    if (this.enableFile) {
      try {
        const fileName = levelName === 'error' ? 'error.log' : 'vortex.log';
        const fullPath = path.join(this.logDir, fileName);
        rotateIfNeeded(fullPath);
        fs.appendFileSync(fullPath, `${line}\n`, 'utf8');
      } catch {
        // Non-fatal
      }
    }
  }

  debug(msg, meta) {
    this.write('debug', msg, meta);
  }
  info(msg, meta) {
    this.write('info', msg, meta);
  }
  warn(msg, meta) {
    this.write('warn', msg, meta);
  }
  error(msg, meta) {
    if (meta instanceof Error) {
      this.write('error', msg, { name: meta.name, message: meta.message, stack: meta.stack });
    } else {
      this.write('error', msg, meta);
    }
  }
}

function safeStringify(obj) {
  try {
    return JSON.stringify(obj, (_, v) => {
      if (v instanceof Error) {
        return { name: v.name, message: v.message, stack: v.stack };
      }
      if (typeof v === 'bigint') return v.toString();
      return v;
    });
  } catch {
    return '[unserializable]';
  }
}

export const logger = new Logger('vortex');
