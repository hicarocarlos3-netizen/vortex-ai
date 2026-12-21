import { Events } from 'discord.js';
import { BRAND } from '../config/constants.js';
import { baseEmbed } from '../utils/embeds.js';
import { truncate } from '../utils/text.js';

export function registerAuditEvents(client, ctx) {
  client.on(Events.GuildCreate, async (guild) => {
    await ctx.repos.guilds.ensure(guild.id);
    ctx.log.info(`Entrou em novo servidor: ${guild.name} (${guild.id})`);
  });

  client.on(Events.GuildMemberAdd, async (member) => {
    try {
      const settings = await ctx.repos.guilds.ensure(member.guild.id);
      if (!settings.welcome_channel_id) return;
      const ch = member.guild.channels.cache.get(settings.welcome_channel_id);
      if (!ch?.isTextBased()) return;
      await ch.send({
        embeds: [
          baseEmbed(BRAND.COLOR_SUCCESS)
            .setTitle(`👋 Bem-vindo(a) ao ${member.guild.name}!`)
            .setThumbnail(member.user.displayAvatarURL?.() || null)
            .setDescription(
              `Olá <@${member.id}>! Agora somos **${member.guild.memberCount}** membros.\nFique à vontade para conversar comigo mencionando **@VØRTEX AI** ou usando \`/ajuda\`!`
            ),
        ],
      });
    } catch (err) {
      ctx.log.warn('Erro no evento guildMemberAdd', err.message);
    }
  });

  client.on(Events.MessageDelete, async (message) => {
    try {
      if (!message.guild || message.author?.bot) return;
      const settings = await ctx.repos.guilds.ensure(message.guild.id);
      if (!settings.log_channel_id) return;
      const ch = message.guild.channels.cache.get(settings.log_channel_id);
      if (!ch?.isTextBased()) return;
      await ch.send({
        embeds: [
          baseEmbed(BRAND.COLOR_WARNING)
            .setTitle('🗑️ Mensagem Apagada')
            .addFields(
              { name: 'Autor', value: message.author ? `<@${message.author.id}>` : 'Desconhecido', inline: true },
              { name: 'Canal', value: `<#${message.channelId}>`, inline: true },
              { name: 'Conteúdo', value: truncate(message.content || '[Sem texto/anexo]', 1000) }
            ),
        ],
      }).catch(() => {});
    } catch {
      // Non-fatal
    }
  });

  client.on(Events.MessageUpdate, async (oldMsg, newMsg) => {
    try {
      if (!newMsg.guild || newMsg.author?.bot) return;
      if (oldMsg.content === newMsg.content) return;
      const settings = await ctx.repos.guilds.ensure(newMsg.guild.id);

      // Re-run automod on edited message
      await ctx.modService.inspectMessage(newMsg, settings);

      if (!settings.log_channel_id) return;
      const ch = newMsg.guild.channels.cache.get(settings.log_channel_id);
      if (!ch?.isTextBased()) return;
      await ch.send({
        embeds: [
          baseEmbed(BRAND.COLOR_INFO)
            .setTitle('✏️ Mensagem Editada')
            .addFields(
              { name: 'Autor', value: `<@${newMsg.author.id}>`, inline: true },
              { name: 'Canal', value: `<#${newMsg.channelId}>`, inline: true },
              { name: 'Antes', value: truncate(oldMsg.content || '[Não cacheado]', 500) },
              { name: 'Depois', value: truncate(newMsg.content || '[Vazio]', 500) }
            ),
        ],
      }).catch(() => {});
    } catch {
      // Non-fatal
    }
  });
}
