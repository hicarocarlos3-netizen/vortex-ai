import { env } from '../config/env.js';
import { callAnthropic, callGemini, callOpenAICompatible } from './providers.js';
import { buildSystemPrompt } from './prompts.js';
import { ConversationMemory } from './memory.js';
import { VortexError } from '../utils/errors.js';

export class AIEngine {
  constructor({ repos, log, fetchImpl = fetch, envConfig = env }) {
    this.repos = repos;
    this.log = log?.child?.('ai') ?? log;
    this.fetchImpl = fetchImpl;
    this.env = envConfig;
    this.memory = repos?.memory ? new ConversationMemory(repos.memory, this.log) : null;
  }

  async resolveRuntimeConfig() {
    const dbPrimary = await this.repos?.botConfig?.get?.('ai.primaryProvider');
    const dbTemperature = await this.repos?.botConfig?.get?.('ai.temperature');
    const dbMaxTokens = await this.repos?.botConfig?.get?.('ai.maxTokens');
    const dbFallbacks = await this.repos?.botConfig?.get?.('ai.fallbackProviders');

    const primary = String(dbPrimary || this.env.AI_PRIMARY_PROVIDER || 'openai').toLowerCase();
    const fallbacks = Array.isArray(dbFallbacks)
      ? dbFallbacks
      : this.env.AI_FALLBACK_PROVIDERS || ['gemini', 'groq', 'anthropic'];

    const order = [primary, ...fallbacks].filter((p, idx, arr) => p && arr.indexOf(p) === idx);
    return {
      order,
      primary,
      temperature: Number.isFinite(Number(dbTemperature)) ? Number(dbTemperature) : this.env.AI_TEMPERATURE,
      maxTokens: Number.isFinite(Number(dbMaxTokens)) ? Number(dbMaxTokens) : this.env.AI_MAX_TOKENS,
      timeoutMs: this.env.AI_TIMEOUT_MS,
    };
  }

  async getProviderCredentials(provider) {
    const dbKey = await this.repos?.botConfig?.getIntegrationApiKey?.(`ai_${provider}`);
    const dbModel = await this.repos?.botConfig?.get?.(`ai.model.${provider}`);
    const dbIntegration = await this.repos?.botConfig?.getIntegration?.(`ai_${provider}`);
    const disabled = dbIntegration && dbIntegration.enabled === false;

    switch (provider) {
      case 'openai':
        return {
          disabled,
          apiKey: dbKey || this.env.OPENAI_API_KEY,
          model: dbModel || this.env.OPENAI_MODEL,
          baseUrl: this.env.OPENAI_BASE_URL,
        };
      case 'gemini':
        return {
          disabled,
          apiKey: dbKey || this.env.GEMINI_API_KEY,
          model: dbModel || this.env.GEMINI_MODEL,
        };
      case 'anthropic':
        return {
          disabled,
          apiKey: dbKey || this.env.ANTHROPIC_API_KEY,
          model: dbModel || this.env.ANTHROPIC_MODEL,
        };
      case 'groq':
        return {
          disabled,
          apiKey: dbKey || this.env.GROQ_API_KEY,
          model: dbModel || this.env.GROQ_MODEL,
          baseUrl: 'https://api.groq.com/openai/v1',
        };
      case 'compatible':
        return {
          disabled,
          apiKey: dbKey || this.env.COMPATIBLE_API_KEY,
          model: dbModel || this.env.COMPATIBLE_MODEL,
          baseUrl: this.env.COMPATIBLE_BASE_URL,
        };
      default:
        return { disabled: true, apiKey: '', model: '' };
    }
  }

  async getConfiguredProviders() {
    const all = ['openai', 'gemini', 'anthropic', 'groq', 'compatible'];
    const statuses = [];
    for (const provider of all) {
      const creds = await this.getProviderCredentials(provider);
      const ready =
        !creds.disabled &&
        (provider === 'compatible'
          ? Boolean(creds.baseUrl && creds.model)
          : Boolean(creds.apiKey));
      statuses.push({
        provider,
        ready,
        disabled: Boolean(creds.disabled),
        model: creds.model || 'não definido',
      });
    }
    return statuses;
  }

  async rawComplete({ systemPrompt = '', messages = [], images = [], temperature = null, maxTokens = null }) {
    const runtime = await this.resolveRuntimeConfig();
    const errors = [];

    for (const provider of runtime.order) {
      const creds = await this.getProviderCredentials(provider);
      if (creds.disabled) continue;
      const isReady =
        provider === 'compatible'
          ? Boolean(creds.baseUrl && creds.model)
          : Boolean(creds.apiKey);
      if (!isReady) continue;

      try {
        const opts = {
          apiKey: creds.apiKey,
          model: creds.model,
          baseUrl: creds.baseUrl,
          systemPrompt,
          messages,
          images,
          temperature: temperature ?? runtime.temperature,
          maxTokens: maxTokens ?? runtime.maxTokens,
          timeoutMs: runtime.timeoutMs,
          fetchImpl: this.fetchImpl,
        };

        if (provider === 'gemini') return await callGemini(opts);
        if (provider === 'anthropic') return await callAnthropic(opts);
        return await callOpenAICompatible({ ...opts, providerName: provider });
      } catch (err) {
        errors.push(`${provider}: ${err.message}`);
        this.log?.warn?.(`Falha no provedor de IA "${provider}", tentando próximo fallback...`, err.message);
      }
    }

    if (errors.length === 0) {
      throw new VortexError(
        'No AI provider configured',
        'AI_NOT_CONFIGURED',
        'Nenhum provedor de IA está configurado ainda. Configure uma chave (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY` ou `ANTHROPIC_API_KEY`) no `.env` ou via `/dono integracao`.'
      );
    }

    throw new VortexError(
      `All AI providers failed: ${errors.join(' | ')}`,
      'AI_ALL_FAILED',
      'Não consegui obter resposta dos provedores de IA no momento. Tente novamente em instantes.'
    );
  }

  async chat({
    guildId,
    channelId,
    userId,
    authorName = 'Usuário',
    guildName = 'Discord',
    channelName = '',
    prompt,
    images = [],
    textBlocks = [],
    mode = 'chat',
    personalityId = null,
    customPrompt = '',
    useMemory = true,
    memoryLimit = 18,
    faq = [],
    ticketInfo = null,
    searchContext = '',
  }) {
    let contextMessages = [];
    let summary = '';
    let recentBotReplies = [];

    if (useMemory && this.memory && channelId) {
      const ctx = await this.memory.getContext(channelId, memoryLimit);
      contextMessages = ctx.messages;
      summary = ctx.summary;
      recentBotReplies = this.memory.getRecentReplies(channelId);
    }

    const userFullContent = [
      authorName ? `[${authorName}]: ${prompt}` : prompt,
      ...textBlocks,
    ]
      .filter(Boolean)
      .join('\n\n');

    const systemPrompt = buildSystemPrompt({
      personalityId: personalityId || 'padrao',
      customPrompt,
      mode,
      guildName,
      channelName,
      summary,
      faq,
      ticketInfo,
      searchContext,
      recentBotReplies,
    });

    const messages = [
      ...contextMessages,
      { role: 'user', content: userFullContent || 'Olá!' },
    ];

    const result = await this.rawComplete({ systemPrompt, messages, images });

    if (useMemory && this.memory && channelId) {
      await this.memory.recordExchange({
        guildId,
        channelId,
        userId,
        authorName,
        userContent: prompt || '[Anexo enviado]',
        assistantContent: result.text,
        maxKeep: Math.max(24, memoryLimit * 2),
        aiEngine: this,
      });
    } else if (this.memory && channelId) {
      this.memory.trackReply(channelId, result.text);
    }

    await this.repos?.analytics?.track?.('ai_completion', {
      guildId,
      userId,
      meta: { provider: result.provider, model: result.model, mode, hasImages: images.length > 0 },
    });

    return result;
  }
}
