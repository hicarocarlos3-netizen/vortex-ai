import { env } from '../config/env.js';

export const INTEGRATION_CATALOG = [
  { id: 'ai_openai', name: 'OpenAI (GPT)', category: 'IA', envKey: 'OPENAI_API_KEY' },
  { id: 'ai_gemini', name: 'Google Gemini', category: 'IA', envKey: 'GEMINI_API_KEY' },
  { id: 'ai_anthropic', name: 'Anthropic Claude', category: 'IA', envKey: 'ANTHROPIC_API_KEY' },
  { id: 'ai_groq', name: 'Groq (Llama/Mixtral)', category: 'IA', envKey: 'GROQ_API_KEY' },
  { id: 'ai_compatible', name: 'OpenAI-Compatible (Ollama/OpenRouter)', category: 'IA', envKey: 'COMPATIBLE_BASE_URL' },
  { id: 'search_tavily', name: 'Tavily Search', category: 'Pesquisa', envKey: 'TAVILY_API_KEY' },
  { id: 'search_brave', name: 'Brave Search', category: 'Pesquisa', envKey: 'BRAVE_SEARCH_API_KEY' },
  { id: 'search_serper', name: 'Serper Google Search', category: 'Pesquisa', envKey: 'SERPER_API_KEY' },
  { id: 'media_tenor', name: 'Tenor GIFs', category: 'Mídia', envKey: 'TENOR_API_KEY' },
  { id: 'media_giphy', name: 'Giphy GIFs', category: 'Mídia', envKey: 'GIPHY_API_KEY' },
  { id: 'github', name: 'GitHub API', category: 'Dev', envKey: 'GITHUB_TOKEN' },
];

export class IntegrationManager {
  constructor(repos, envConfig = env) {
    this.repos = repos;
    this.env = envConfig;
  }

  async getStatusList() {
    const dbItems = await this.repos.botConfig.listIntegrations();
    const dbMap = new Map(dbItems.map((i) => [i.id, i]));

    return INTEGRATION_CATALOG.map((item) => {
      const dbEntry = dbMap.get(item.id);
      const envConfigured = Boolean(this.env[item.envKey]);
      const configured = Boolean(dbEntry?.hasKey || envConfigured);
      const enabled = dbEntry ? dbEntry.enabled : true;
      return {
        ...item,
        configured,
        enabled,
        source: dbEntry?.hasKey ? 'banco (criptografado)' : envConfigured ? '.env' : 'não configurada',
      };
    });
  }

  async configureIntegration({ id, apiKey = null, enabled = true }) {
    const meta = INTEGRATION_CATALOG.find((c) => c.id === id);
    if (!meta) {
      throw new Error(`Integração desconhecida: ${id}`);
    }
    return this.repos.botConfig.setIntegration({
      id: meta.id,
      name: meta.name,
      enabled,
      apiKey,
    });
  }
}
