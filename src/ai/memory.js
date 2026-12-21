import { buildSummaryPrompt } from './prompts.js';

export class ConversationMemory {
  constructor(memoryRepo, log) {
    this.repo = memoryRepo;
    this.log = log;
    this.recentReplies = new Map(); // channelId -> string[]
  }

  trackReply(channelId, text) {
    const key = String(channelId);
    const list = this.recentReplies.get(key) || [];
    list.push(String(text).slice(0, 200));
    if (list.length > 6) list.shift();
    this.recentReplies.set(key, list);
  }

  getRecentReplies(channelId) {
    return this.recentReplies.get(String(channelId)) || [];
  }

  async getContext(channelId, limit = 18) {
    const [rows, summary] = await Promise.all([
      this.repo.getRecent(channelId, limit),
      this.repo.getSummary(channelId),
    ]);
    const messages = rows.map((r) => ({
      role: r.role === 'assistant' ? 'assistant' : 'user',
      content: r.role === 'assistant' ? r.content : `${r.author_name ? `[${r.author_name}]: ` : ''}${r.content}`,
    }));
    return { messages, summary, rawCount: rows.length };
  }

  async recordExchange({ guildId, channelId, userId, authorName, userContent, assistantContent, maxKeep = 40, aiEngine = null }) {
    await this.repo.addMessage({
      guildId,
      channelId,
      userId,
      role: 'user',
      authorName,
      content: userContent,
    });
    await this.repo.addMessage({
      guildId,
      channelId,
      userId: 'vortex-ai',
      role: 'assistant',
      authorName: 'VØRTEX AI',
      content: assistantContent,
    });
    this.trackReply(channelId, assistantContent);

    const count = await this.repo.countChannel(channelId);
    if (count > maxKeep) {
      if (aiEngine) {
        try {
          const oldMessages = await this.repo.getRecent(channelId, count);
          const toSummarize = oldMessages.slice(0, Math.max(0, oldMessages.length - Math.floor(maxKeep / 2)));
          if (toSummarize.length >= 6) {
            const summaryRes = await aiEngine.rawComplete({
              messages: buildSummaryPrompt(toSummarize),
              temperature: 0.3,
              maxTokens: 450,
            });
            if (summaryRes?.text) {
              await this.repo.setSummary(guildId, channelId, summaryRes.text);
            }
          }
        } catch (err) {
          this.log?.warn('Falha ao atualizar resumo automático de memória', err.message);
        }
      }
      await this.repo.pruneChannel(channelId, maxKeep);
    }
  }
}
