import { Events, PermissionFlagsBits } from 'discord.js';
import { processAttachments } from '../ai/attachments.js';
import {
  BOT_COMMAND_LIMITATION_NOTICE,
  detectOtherBotCommandRequest,
  extractBotMessageContext,
  shouldRespondToOtherBot,
} from '../integrations/botInterop.js';
import { parseVCommand, resolveVTarget } from '../systems/fun/vParser.js';
import { errorEmbed } from '../utils/embeds.js';
import { formatUserError } from '../utils/errors.js';
import { isBotOwner } from '../utils/permissions.js';
import { rateLimiter } from '../utils/rateLimit.js';
import { splitMessage } from '../utils/text.js';

function isCallingVortex(message, botUserId) {
  if (message.mentions?.users?.has?.(botUserId)) return true;
  if (message.mentions?.repliedUser?.id === botUserId) return true;
  const content = String(message.content || '');
  return /\b(v[øo]rtex|vortex\s*ai)\b/i.test(content);
}

export function registerMessageEvent(client, ctx) {
  client.on(Events.MessageCreate, async (message) => {
    try {
      if (!message || !message.author) return;
      if (message.author.id === client.user?.id) return;

      // Global blacklist check
      if (!isBotOwner(message.author.id)) {
        const blocked = await ctx.repos.botConfig.isBlacklisted(message.author.id);
        if (blocked) return;
      }

      // ---- Direct Messages (DM) AI Chat ----
      if (!message.guild) {
        if (message.author.bot) return;
        const maintenance = await ctx.ownerService.isMaintenanceMode();
        if (maintenance && !isBotOwner(message.author.id)) return;
        await handleAiConversation(message, null, ctx, 'chat');
        return;
      }

      const settings = await ctx.repos.guilds.ensure(message.guild.id);

      // ---- Other Bots Interoperability ----
      if (message.author.bot) {
        if (shouldRespondToOtherBot(message, settings, client.user.id)) {
          const botContext = extractBotMessageContext(message);
          if (botContext) {
            await handleAiConversation(
              message,
              settings,
              ctx,
              'chat',
              `[Mensagem do bot ${message.author.username}]: ${botContext}`
            );
          }
        }
        return;
      }

      // ---- AutoMod Security Check (runs first) ----
      const modActed = await ctx.modService.inspectMessage(message, settings);
      if (modActed) return;

      // ---- Ticket System (always logs & handles messages inside open tickets) ----
      const wasTicket = await ctx.ticketService.handleMessage(message, settings);
      if (wasTicket) return;

      // ---- XP & Community Achievements ----
      if (settings.xp_enabled) {
        const xpRes = await ctx.xpService.awardMessageXp(message.guild.id, message.author.id);
        if (xpRes.leveledUp) {
          const ch = message.channel;
          if (ch?.isTextBased?.()) {
            const msg = await ch
              .send({
                content: `🎉 Parabéns <@${message.author.id}>! Você subiu para o **nível ${xpRes.newLevel}**!${
                  xpRes.unlocked.length
                    ? `\n🏅 Nova(s) conquista(s): ${xpRes.unlocked.map((a) => `${a.emoji} **${a.name}**`).join(', ')}`
                    : ''
                }`,
              })
              .catch(() => null);
            if (msg) setTimeout(() => msg.delete().catch(() => {}), 12_000);
          }
        }
      }

      // Ignored channels check (for V prefix & spontaneous AI)
      const ignoredChannel = (settings.ignored_channels || []).includes(message.channelId);

      // ---- V Prefix System (NO slash!) ----
      if (settings.v_prefix_enabled && !ignoredChannel) {
        const parsed = parseVCommand(message.content);
        if (parsed) {
          const { def, argsText } = parsed;
          const { target, secondTarget } = await resolveVTarget(message);

          const result = await ctx.funEngine.execute(def.name, {
            guildId: message.guild.id,
            channelId: message.channelId,
            author: message.author,
            member: message.member,
            target,
            secondTarget,
            text: argsText,
            via: 'v',
          });

          await message.reply({
            embeds: result.embeds || [],
            components: result.components || [],
            allowedMentions: { parse: ['users'] },
          });
          return;
        }
      }

      // ---- AI Chat Trigger Evaluation ----
      if (!settings.ai_enabled || ignoredChannel) return;

      const maintenance = await ctx.ownerService.isMaintenanceMode();
      if (maintenance && !isBotOwner(message.author.id)) return;

      const called = isCallingVortex(message, client.user.id);
      const isDedicatedChannel = (settings.ai_channels || []).includes(message.channelId);

      let mode = null;
      if (called) {
        mode = 'chat';
      } else if (settings.ai_mode === 'active_channels' && isDedicatedChannel) {
        mode = 'chat';
      } else if (settings.ai_mode === 'spontaneous') {
        const eligibleText = (message.content || '').trim().length >= 12;
        if (eligibleText && Math.random() < (settings.ai_chance || 0.12)) {
          mode = 'community_spontaneous';
        }
      }

      if (!mode) return;

      // Per-channel AI cooldown
      const cooldownMs = Math.max(2, Number(settings.ai_cooldown_sec) || 8) * 1000;
      const rl = rateLimiter.check(`ai:${message.channelId}`, 1, cooldownMs);
      if (!rl.allowed && !called) return;

      // Check Discord SendMessages permission
      const perms = message.channel.permissionsFor?.(message.guild.members.me);
      if (perms && !perms.has(PermissionFlagsBits.SendMessages)) return;

      await handleAiConversation(message, settings, ctx, mode);
    } catch (err) {
      ctx.log.error('Erro ao processar messageCreate', err);
    }
  });
}

async function handleAiConversation(message, settings, ctx, mode = 'chat', overridePrompt = null) {
  const rawContent = overridePrompt ?? String(message.content || '').replace(new RegExp(`<@!?${message.client.user.id}>`, 'g'), '').trim();

  if (detectOtherBotCommandRequest(rawContent)) {
    await message.reply({ content: BOT_COMMAND_LIMITATION_NOTICE });
    return;
  }

  const { images, textBlocks, warnings } = await processAttachments(message.attachments);
  if (!rawContent && images.length === 0 && textBlocks.length === 0) {
    await message.reply({
      content: 'Oi! Como posso te ajudar hoje? 😊 Pode mandar sua pergunta, imagem ou arquivo!',
      allowedMentions: { parse: ['users'] },
    });
    return;
  }

  const userData = message.guild
    ? await ctx.repos.users.ensure(message.guild.id, message.author.id)
    : null;

  try {
    await message.channel.sendTyping?.();
    const res = await ctx.aiEngine.chat({
      guildId: message.guild?.id || 'dm',
      channelId: message.channelId,
      userId: message.author.id,
      authorName: message.author.displayName || message.author.username,
      guildName: message.guild?.name || 'DM',
      channelName: message.channel?.name || 'dm',
      prompt: rawContent || 'Analise o anexo enviado.',
      images,
      textBlocks,
      mode,
      personalityId: userData?.personality || settings?.ai_personality || 'padrao',
      customPrompt: settings?.ai_custom_prompt || '',
      useMemory: settings ? settings.memory_enabled : true,
      memoryLimit: settings?.memory_limit || 18,
    });

    const output = warnings.length ? `${res.text}\n\n_${warnings.join(' | ')}_` : res.text;
    const chunks = splitMessage(output);
    for (let i = 0; i < chunks.length; i++) {
      if (i === 0) {
        await message.reply({ content: chunks[i], allowedMentions: { parse: ['users'] } });
      } else {
        await message.channel.send({ content: chunks[i], allowedMentions: { parse: ['users'] } });
      }
    }
  } catch (err) {
    ctx.log.warn('Erro ao gerar resposta de IA', err.message);
    if (mode === 'chat') {
      await message.reply({
        embeds: [errorEmbed('VØRTEX AI', formatUserError(err))],
      }).catch(() => {});
    }
  }
}
