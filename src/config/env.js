import 'dotenv/config';
import { z } from 'zod';

const boolFromEnv = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1' || v === 'yes');

const intFromEnv = (fallback) =>
  z
    .string()
    .optional()
    .transform((v) => {
      const n = Number.parseInt(v ?? '', 10);
      return Number.isFinite(n) ? n : fallback;
    });

const floatFromEnv = (fallback) =>
  z
    .string()
    .optional()
    .transform((v) => {
      const n = Number.parseFloat(v ?? '');
      return Number.isFinite(n) ? n : fallback;
    });

const envSchema = z.object({
  NODE_ENV: z.string().default('production'),
  DISCORD_TOKEN: z.string().default(''),
  DISCORD_CLIENT_ID: z.string().default(''),
  DISCORD_GUILD_ID: z.string().default(''),
  OWNER_IDS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    ),
  AUTO_DEPLOY_COMMANDS: boolFromEnv,

  DB_CLIENT: z.enum(['postgres', 'sqlite']).default('postgres'),
  DATABASE_URL: z.string().default(''),
  DATABASE_SSL: boolFromEnv,
  SQLITE_PATH: z.string().default('./data/vortex.sqlite'),

  ENCRYPTION_KEY: z.string().default(''),

  AI_PRIMARY_PROVIDER: z
    .enum(['openai', 'gemini', 'anthropic', 'groq', 'compatible'])
    .default('openai'),
  AI_FALLBACK_PROVIDERS: z
    .string()
    .default('gemini,groq,anthropic')
    .transform((v) =>
      v
        .split(',')
        .map((p) => p.trim().toLowerCase())
        .filter(Boolean)
    ),
  AI_TEMPERATURE: floatFromEnv(0.75),
  AI_MAX_TOKENS: intFromEnv(1200),
  AI_TIMEOUT_MS: intFromEnv(30000),
  AI_CONTEXT_MESSAGES: intFromEnv(18),

  OPENAI_API_KEY: z.string().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_BASE_URL: z.string().default('https://api.openai.com/v1'),

  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),

  ANTHROPIC_API_KEY: z.string().default(''),
  ANTHROPIC_MODEL: z.string().default('claude-3-5-haiku-latest'),

  GROQ_API_KEY: z.string().default(''),
  GROQ_MODEL: z.string().default('llama-3.3-70b-versatile'),

  COMPATIBLE_API_KEY: z.string().default(''),
  COMPATIBLE_MODEL: z.string().default(''),
  COMPATIBLE_BASE_URL: z.string().default(''),

  TAVILY_API_KEY: z.string().default(''),
  BRAVE_SEARCH_API_KEY: z.string().default(''),
  SERPER_API_KEY: z.string().default(''),
  TENOR_API_KEY: z.string().default(''),
  GIPHY_API_KEY: z.string().default(''),
  GITHUB_TOKEN: z.string().default(''),

  HEALTH_PORT: intFromEnv(3000),
  HEALTH_HOST: z.string().default('0.0.0.0'),
  METRICS_TOKEN: z.string().default(''),

  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  LOG_DIR: z.string().default('./logs'),
});

export function loadEnv(overrides = {}) {
  const merged = { ...process.env, ...overrides };
  const parsed = envSchema.safeParse(merged);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Configuração de ambiente inválida: ${details}`);
  }
  return Object.freeze(parsed.data);
}

export const env = loadEnv();
