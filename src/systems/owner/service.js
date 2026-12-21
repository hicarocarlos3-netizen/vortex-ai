import { isBotOwner } from '../../utils/permissions.js';
import { VortexError } from '../../utils/errors.js';

export class OwnerService {
  constructor({ repos, aiEngine, integrationManager, client, log, shutdownFn }) {
    this.repos = repos;
    this.aiEngine = aiEngine;
    this.integrationManager = integrationManager;
    this.client = client;
    this.log = log?.child?.('owner') ?? log;
    this.shutdownFn = shutdownFn;
  }

  assertOwner(userId, explicitOwnerIds = null) {
    if (!isBotOwner(userId, explicitOwnerIds)) {
      this.log?.warn?.(`Tentativa não autorizada de acesso ao controle de dono por ${userId}`);
      throw new VortexError(
        `Unauthorized owner access by ${userId}`,
        'OWNER_ONLY',
        '🔒 **Acesso Restrito:** Apenas o **dono da aplicação** pode executar comandos de controle global do VØRTEX AI.'
      );
    }
  }

  async setGlobalAI({ actorId, provider = null, model = null, temperature = null, maxTokens = null }) {
    this.assertOwner(actorId);
    if (provider) await this.repos.botConfig.set('ai.primaryProvider', provider);
    if (provider && model) await this.repos.botConfig.set(`ai.model.${provider}`, model);
    if (temperature !== null && temperature !== undefined) {
      await this.repos.botConfig.set('ai.temperature', Math.max(0, Math.min(2, Number(temperature))));
    }
    if (maxTokens !== null && maxTokens !== undefined) {
      await this.repos.botConfig.set('ai.maxTokens', Math.max(100, Math.min(8000, Number(maxTokens))));
    }
    return this.aiEngine.resolveRuntimeConfig();
  }

  async setMaintenance({ actorId, enabled, message = '' }) {
    this.assertOwner(actorId);
    await this.repos.botConfig.set('global.maintenance', Boolean(enabled));
    if (message) await this.repos.botConfig.set('global.maintenanceMessage', message.slice(0, 300));
    return Boolean(enabled);
  }

  async isMaintenanceMode() {
    return Boolean(await this.repos.botConfig.get('global.maintenance', false));
  }

  async setIntegration({ actorId, id, apiKey = null, enabled = true }) {
    this.assertOwner(actorId);
    return this.integrationManager.configureIntegration({ id, apiKey, enabled });
  }

  async getPrivateStatus(actorId) {
    this.assertOwner(actorId);
    const [runtime, providers, integrations, globalStats, blacklist, totalUsers, tickets] = await Promise.all([
      this.aiEngine.resolveRuntimeConfig(),
      this.aiEngine.getConfiguredProviders(),
      this.integrationManager.getStatusList(),
      this.repos.analytics.getGlobalStats(),
      this.repos.botConfig.listBlacklist(),
      this.repos.users.countTotalUsers(),
      this.repos.tickets.countStats(),
    ]);
    const maintenance = await this.isMaintenanceMode();
    return {
      runtime,
      providers,
      integrations,
      globalStats,
      blacklistCount: blacklist.length,
      totalUsers,
      tickets,
      maintenance,
      memoryMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
      uptimeSec: Math.floor(process.uptime()),
      guilds: this.client?.guilds?.cache?.size ?? 0,
    };
  }

  async restart(actorId) {
    this.assertOwner(actorId);
    this.log?.warn?.(`Reinicialização solicitada pelo dono ${actorId}.`);
    setTimeout(() => {
      if (this.shutdownFn) this.shutdownFn('restart', 0);
      else process.exit(0);
    }, 1000).unref?.();
  }

  async shutdown(actorId) {
    this.assertOwner(actorId);
    this.log?.warn?.(`Desligamento solicitado pelo dono ${actorId}.`);
    setTimeout(() => {
      if (this.shutdownFn) this.shutdownFn('shutdown', 0);
      else process.exit(0);
    }, 1000).unref?.();
  }
}
