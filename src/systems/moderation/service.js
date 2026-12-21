import { PermissionFlagsBits } from 'discord.js';
import { BRAND } from '../../config/constants.js';
import { baseEmbed, warningEmbed } from '../../utils/embeds.js';
import { isGuildStaff } from '../../utils/permissions.js';
import { formatDuration } from '../../utils/text.js';
import { AutomodDetector } from './detector.js';

export class ModerationService {
  constructor({ repos, log }) {
    this.repos = repos;
    this.log = log?.child?.('mod') ?? log;
    this.detector = new AutomodDetector();
  }

  async sendModLog(guild, settings, embed) {
    const channelId = settings.mod_log_channel_id || settings.log_channel_id;
    if (!channelId) return;
    const ch = guild.channels.cache.get(channelId);
    if (ch?.isTextBased()) {
      await ch.send({ embeds: [embed] }).catch(() => {});
    }
  }

  async recordAndLogCase({ guild, settings, action, targetId, moderatorId, reason, durationMs = null }) {
    const modCase = await this.repos.moderation.addCase({
      guildId: guild.id,
      action,
      userId: targetId,
      moderatorId,
      reason,
      durationMs,
    });

    const embed = baseEmbed(BRAND.COLOR_MOD)
      .setTitle(`🛡️ Caso #${modCase.caseNumber} — ${action.toUpperCase()}`)
      .addFields(
        { name: 'Usuário', value: `<@${targetId}> (\`${targetId}\`)`, inline: true },
        { name: 'Moderador', value: `<@${moderatorId}>`, inline: true },
        ...(durationMs ? [{ name: 'Duração', value: formatDuration(durationMs), inline: true }] : []),
        { name: 'Motivo', value: reason || 'Não informado' }
      );

    await this.sendModLog(guild, settings, embed);
    await this.repos.analytics.track(`mod_${action}`, { guildId: guild.id, userId: targetId });
    return modCase;
  }

  async inspectMessage(message, settings) {
    if (!message.guild || message.author.bot) return false;
    if (!settings.automod_enabled) return false;
    if (isGuildStaff(message.member, settings.staff_role_ids)) return false;

    const ignoredRoles = settings.ignored_role_ids || [];
    if (ignoredRoles.some((rid) => message.member?.roles?.cache?.has(rid))) return false;

    const violations = this.detector.check(
      {
        guildId: message.guild.id,
        authorId: message.author.id,
        content: message.content,
        mentionCount: (message.mentions?.users?.size || 0) + (message.mentions?.roles?.size || 0),
      },
      settings
    );

    if (violations.length === 0) return false;

    const primary = violations.sort((a, b) => {
      const rank = { high: 3, medium: 2, low: 1 };
      return (rank[b.severity] || 0) - (rank[a.severity] || 0);
    })[0];

    const me = message.guild.members.me;
    const actionMode = settings.automod_action || 'warn_delete';
    const actionsTaken = [];

    if (actionMode !== 'warn_only' && me?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      await message.delete().catch(() => {});
      actionsTaken.push('mensagem removida');
    }

    await this.repos.moderation.addWarning({
      guildId: message.guild.id,
      userId: message.author.id,
      moderatorId: me?.id || 'vortex-automod',
      reason: `[AutoMod] ${primary.reason}`,
    });
    actionsTaken.push('aviso registrado');

    const activeWarnings = await this.repos.moderation.getWarnings(message.guild.id, message.author.id, true);

    // Auto-timeout for high-severity scams or 3+ warnings if bot has permission
    if (
      (primary.severity === 'high' || activeWarnings.length >= 3 || actionMode === 'timeout') &&
      me?.permissions.has(PermissionFlagsBits.ModerateMembers) &&
      message.member?.moderatable
    ) {
      const timeoutMs = primary.severity === 'high' ? 60 * 60_000 : 10 * 60_000;
      await message.member.timeout(timeoutMs, `[AutoMod] ${primary.reason}`).catch(() => {});
      actionsTaken.push(`silenciado por ${formatDuration(timeoutMs)}`);
    }

    await this.recordAndLogCase({
      guild: message.guild,
      settings,
      action: `automod:${primary.type}`,
      targetId: message.author.id,
      moderatorId: me?.id || 'vortex-automod',
      reason: `${primary.reason} (${actionsTaken.join(', ')})`,
    });

    const notice = await message.channel
      .send({
        content: `<@${message.author.id}>`,
        embeds: [
          warningEmbed(
            'AutoMod — Ação Aplicada',
            `**Motivo:** ${primary.reason}\n**Ações:** ${actionsTaken.join(' • ')}\n**Avisos ativos:** ${activeWarnings.length}`
          ),
        ],
      })
      .catch(() => null);

    if (notice) {
      setTimeout(() => notice.delete().catch(() => {}), 8_000);
    }

    return true;
  }
}
