import { rateLimiter } from '../utils/rateLimit.js';

const BOT_LOOP_WINDOW_MS = 60_000;
const BOT_LOOP_MAX_REPLIES = 3;

export function extractBotMessageContext(message) {
  const parts = [];
  if (message.content?.trim()) {
    parts.push(message.content.trim());
  }
  if (Array.isArray(message.embeds) && message.embeds.length > 0) {
    for (const embed of message.embeds.slice(0, 3)) {
      const embedBits = [];
      if (embed.title) embedBits.push(`Título: ${embed.title}`);
      if (embed.description) embedBits.push(`Descrição: ${embed.description}`);
      if (Array.isArray(embed.fields) && embed.fields.length > 0) {
        embedBits.push(
          embed.fields
            .slice(0, 6)
            .map((f) => `${f.name}: ${f.value}`)
            .join(' | ')
        );
      }
      if (embedBits.length > 0) {
        parts.push(`[Embed] ${embedBits.join(' — ')}`);
      }
    }
  }
  return parts.join('\n').trim();
}

export function shouldRespondToOtherBot(message, guildSettings, botUserId) {
  if (!message?.author?.bot) return false;
  if (message.author.id === botUserId) return false; // Never talk to self
  if (!guildSettings?.bot_interop_enabled) return false;

  const allowedBots = guildSettings.allowed_bot_ids || [];
  const allowedChannels = guildSettings.bot_interop_channels || [];

  const botAllowed = allowedBots.length === 0 || allowedBots.includes(message.author.id);
  const channelAllowed = allowedChannels.length === 0 || allowedChannels.includes(message.channelId);
  if (!botAllowed || !channelAllowed) return false;

  const mentionedMe = message.mentions?.users?.has?.(botUserId);
  const repliedToMe = message.mentions?.repliedUser?.id === botUserId;
  if (!mentionedMe && !repliedToMe && allowedBots.length === 0) {
    // Only auto-react to unmentioned bots if explicitly allow-listed
    return false;
  }

  // Anti-loop protection between bots
  const check = rateLimiter.check(
    `bot-loop:${message.channelId}:${message.author.id}`,
    BOT_LOOP_MAX_REPLIES,
    BOT_LOOP_WINDOW_MS
  );
  return check.allowed;
}

export function detectOtherBotCommandRequest(text) {
  const lower = String(text || '').toLowerCase();
  const patterns = [
    /\b(execute|executa|rode|roda|use|usa|chama|chame|manda)\b.*\b(comando|slash|\/[a-z0-9_-]+)\b.*\b(outro bot|bot de musica|loritta|mee6|dyno|carl|mudae|koya)\b/i,
    /\b(tocar|toque|play)\b.*\b(no bot|via bot)\b/i,
  ];
  return patterns.some((re) => re.test(lower));
}

export const BOT_COMMAND_LIMITATION_NOTICE =
  'ℹ️ **Transparência Discord:** A API oficial do Discord **não permite** que um bot execute comandos Slash (`/comando`) de outro bot diretamente. Não vou fingir que executei — mas posso ler mensagens/embeds de bots autorizados e te orientar sobre qual comando usar!';
