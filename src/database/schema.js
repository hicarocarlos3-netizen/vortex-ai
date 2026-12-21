export function getSchemaStatements(dialect = 'postgres') {
  const isPg = dialect === 'postgres';
  const idPk = isPg ? 'BIGSERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const ts = isPg ? 'TIMESTAMPTZ NOT NULL DEFAULT NOW()' : "TEXT NOT NULL DEFAULT (datetime('now'))";
  const bool = isPg ? 'BOOLEAN NOT NULL DEFAULT FALSE' : 'INTEGER NOT NULL DEFAULT 0';
  const boolTrue = isPg ? 'BOOLEAN NOT NULL DEFAULT TRUE' : 'INTEGER NOT NULL DEFAULT 1';

  return [
    `CREATE TABLE IF NOT EXISTS guilds (
      guild_id TEXT PRIMARY KEY,
      ai_enabled ${boolTrue},
      ai_mode TEXT NOT NULL DEFAULT 'mention',
      ai_channels TEXT NOT NULL DEFAULT '[]',
      ignored_channels TEXT NOT NULL DEFAULT '[]',
      ai_personality TEXT NOT NULL DEFAULT 'padrao',
      ai_custom_prompt TEXT NOT NULL DEFAULT '',
      ai_chance REAL NOT NULL DEFAULT 0.12,
      ai_cooldown_sec INTEGER NOT NULL DEFAULT 8,
      memory_enabled ${boolTrue},
      memory_limit INTEGER NOT NULL DEFAULT 18,
      v_prefix_enabled ${boolTrue},
      bot_interop_enabled ${bool},
      bot_interop_channels TEXT NOT NULL DEFAULT '[]',
      allowed_bot_ids TEXT NOT NULL DEFAULT '[]',
      log_channel_id TEXT,
      mod_log_channel_id TEXT,
      welcome_channel_id TEXT,
      ticket_log_channel_id TEXT,
      ticket_category_id TEXT,
      staff_role_ids TEXT NOT NULL DEFAULT '[]',
      ignored_role_ids TEXT NOT NULL DEFAULT '[]',
      automod_enabled ${boolTrue},
      automod_spam ${boolTrue},
      automod_scam ${boolTrue},
      automod_profanity ${boolTrue},
      automod_invites ${bool},
      automod_mentions ${boolTrue},
      automod_caps ${bool},
      automod_action TEXT NOT NULL DEFAULT 'warn_delete',
      automod_bad_words TEXT NOT NULL DEFAULT '[]',
      ticket_ai_enabled ${boolTrue},
      ticket_faq TEXT NOT NULL DEFAULT '[]',
      xp_enabled ${boolTrue},
      language TEXT NOT NULL DEFAULT 'pt-BR',
      updated_at ${ts}
    )`,

    `CREATE TABLE IF NOT EXISTS conversation_memory (
      id ${idPk},
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      author_name TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      created_at ${ts}
    )`,
    `CREATE INDEX IF NOT EXISTS idx_memory_channel ON conversation_memory (channel_id, id)`,

    `CREATE TABLE IF NOT EXISTS channel_summaries (
      channel_id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      updated_at ${ts}
    )`,

    `CREATE TABLE IF NOT EXISTS users (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1,
      coins INTEGER NOT NULL DEFAULT 100,
      reputation INTEGER NOT NULL DEFAULT 0,
      messages_count INTEGER NOT NULL DEFAULT 0,
      quiz_wins INTEGER NOT NULL DEFAULT 0,
      last_daily TEXT,
      last_rep_given TEXT,
      achievements TEXT NOT NULL DEFAULT '[]',
      inventory TEXT NOT NULL DEFAULT '[]',
      personality TEXT,
      bio TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      updated_at ${ts},
      PRIMARY KEY (guild_id, user_id)
    )`,
    `CREATE INDEX IF NOT EXISTS idx_users_guild_xp ON users (guild_id, xp DESC)`,

    `CREATE TABLE IF NOT EXISTS tickets (
      id ${idPk},
      guild_id TEXT NOT NULL,
      channel_id TEXT UNIQUE NOT NULL,
      owner_id TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'suporte',
      subject TEXT NOT NULL DEFAULT 'Atendimento Geral',
      priority TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'open',
      claimed_by TEXT,
      ai_paused ${bool},
      financial_flag ${bool},
      summary TEXT NOT NULL DEFAULT '',
      created_at ${ts},
      closed_at TEXT
    )`,
    `CREATE INDEX IF NOT EXISTS idx_tickets_guild_status ON tickets (guild_id, status)`,

    `CREATE TABLE IF NOT EXISTS ticket_messages (
      id ${idPk},
      ticket_id INTEGER NOT NULL,
      author_id TEXT NOT NULL,
      author_tag TEXT NOT NULL,
      is_bot ${bool},
      content TEXT NOT NULL,
      created_at ${ts}
    )`,
    `CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket ON ticket_messages (ticket_id, id)`,

    `CREATE TABLE IF NOT EXISTS warnings (
      id ${idPk},
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      active ${boolTrue},
      created_at ${ts}
    )`,
    `CREATE INDEX IF NOT EXISTS idx_warnings_guild_user ON warnings (guild_id, user_id, active)`,

    `CREATE TABLE IF NOT EXISTS mod_cases (
      id ${idPk},
      guild_id TEXT NOT NULL,
      case_number INTEGER NOT NULL,
      action TEXT NOT NULL,
      user_id TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      duration_ms INTEGER,
      created_at ${ts}
    )`,
    `CREATE INDEX IF NOT EXISTS idx_mod_cases_guild ON mod_cases (guild_id, case_number)`,

    `CREATE TABLE IF NOT EXISTS polls (
      id ${idPk},
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      message_id TEXT UNIQUE,
      creator_id TEXT NOT NULL,
      question TEXT NOT NULL,
      options TEXT NOT NULL,
      closed ${bool},
      ends_at TEXT,
      created_at ${ts}
    )`,

    `CREATE TABLE IF NOT EXISTS poll_votes (
      poll_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      option_index INTEGER NOT NULL,
      PRIMARY KEY (poll_id, user_id)
    )`,

    `CREATE TABLE IF NOT EXISTS bot_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at ${ts}
    )`,

    `CREATE TABLE IF NOT EXISTS integrations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      enabled ${boolTrue},
      encrypted_key TEXT NOT NULL DEFAULT '',
      config TEXT NOT NULL DEFAULT '{}',
      updated_at ${ts}
    )`,

    `CREATE TABLE IF NOT EXISTS blacklist (
      target_id TEXT PRIMARY KEY,
      target_type TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      added_by TEXT NOT NULL,
      created_at ${ts}
    )`,

    `CREATE TABLE IF NOT EXISTS analytics_events (
      id ${idPk},
      guild_id TEXT,
      user_id TEXT,
      event_type TEXT NOT NULL,
      meta TEXT NOT NULL DEFAULT '{}',
      created_at ${ts}
    )`,
    `CREATE INDEX IF NOT EXISTS idx_analytics_type ON analytics_events (event_type, created_at)`,
  ];
}
