import { Events, PermissionFlagsBits } from 'discord.js';
import { buildPollPayload } from '../systems/community/polls.js';
import { playRps } from '../systems/community/games.js';
import { handlePanelInteraction } from '../systems/panel/service.js';
import { buildTicketControlButtons } from '../systems/tickets/ui.js';
import { baseEmbed, errorEmbed, infoEmbed, successEmbed } from '../utils/embeds.js';
import { formatUserError } from '../utils/errors.js';
import { isBotOwner, isGuildAdmin, isGuildStaff } from '../utils/permissions.js';
import { rateLimiter } from '../utils/rateLimit.js';
import { truncate } from '../utils/text.js';

export function registerInteractionEvent(client, ctx) {
  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      // Global blacklist & maintenance check (owner always bypasses)
      const owner = isBotOwner(interaction.user.id);
      if (!owner) {
        const userBlocked = await ctx.repos.botConfig.isBlacklisted(interaction.user.id);
        const guildBlocked = interaction.guildId ? await ctx.repos.botConfig.isBlacklisted(interaction.guildId) : null;
        if (userBlocked || guildBlocked) {
          return safeReply(interaction, {
            embeds: [errorEmbed('Acesso Bloqueado', 'Você ou este servidor está bloqueado globalmente pelo administrador do bot.')],
            ephemeral: true,
          });
        }
        const maintenance = await ctx.ownerService.isMaintenanceMode();
        if (maintenance) {
          const msg = await ctx.repos.botConfig.get('global.maintenanceMessage', 'O VØRTEX AI está em manutenção rápida. Volte em instantes!');
          return safeReply(interaction, { embeds: [infoEmbed('Modo de Manutenção', String(msg))], ephemeral: true });
        }
      }

      // ---- Slash Commands ----
      if (interaction.isChatInputCommand()) {
        const cmd = ctx.commands.byName.get(interaction.commandName);
        if (!cmd) return;

        // Per-user anti-abuse cooldown (5 commands / 6s)
        if (!owner) {
          const rl = rateLimiter.check(`cmd:${interaction.user.id}`, 5, 6_000);
          if (!rl.allowed) {
            return safeReply(interaction, {
              embeds: [errorEmbed('Calma aí!', 'Você está usando comandos rápido demais. Aguarde alguns segundos.')],
              ephemeral: true,
            });
          }
        }

        await ctx.repos.analytics.track('command_slash', {
          guildId: interaction.guildId,
          userId: interaction.user.id,
          meta: { name: interaction.commandName },
        });

        await cmd.execute(interaction, ctx);
        return;
      }

      // ---- Panel Interactions (Buttons / Selects) ----
      if (interaction.customId?.startsWith('panel:')) {
        if (!isGuildAdmin(interaction.member)) {
          return interaction.reply({ embeds: [errorEmbed('Apenas Administradores', 'Somente administradores podem usar o painel.')], ephemeral: true });
        }
        await handlePanelInteraction(interaction, ctx);
        return;
      }

      // ---- Ticket Interactions ----
      if (interaction.isStringSelectMenu() && interaction.customId === 'ticket:open_select') {
        await interaction.deferReply({ ephemeral: true });
        const categoryId = interaction.values[0];
        const res = await ctx.ticketService.openTicket({
          guild: interaction.guild,
          user: interaction.user,
          categoryId,
        });
        if (!res.ok) return interaction.editReply({ embeds: [errorEmbed('Não foi possível abrir', res.error)] });
        return interaction.editReply({ embeds: [successEmbed('Ticket Aberto!', `Acesse seu atendimento em <#${res.channel.id}>.`)] });
      }

      if (interaction.isButton() && interaction.customId.startsWith('ticket:')) {
        const [, action] = interaction.customId.split(':');
        const settings = await ctx.repos.guilds.ensure(interaction.guildId);
        const ticket = await ctx.repos.tickets.getByChannel(interaction.channelId);
        if (!ticket || ticket.status !== 'open') {
          return interaction.reply({ embeds: [errorEmbed('Ticket Inválido', 'Este ticket já está fechado ou não foi encontrado.')], ephemeral: true });
        }

        if (action === 'claim') {
          if (!isGuildStaff(interaction.member, settings.staff_role_ids)) {
            return interaction.reply({ embeds: [errorEmbed('Apenas Staff', 'Apenas membros da equipe podem assumir tickets.')], ephemeral: true });
          }
          const updated = await ctx.repos.tickets.update(ticket.id, { claimed_by: interaction.user.id, ai_paused: true });
          await interaction.update({ components: [buildTicketControlButtons(updated)] });
          await interaction.channel.send({
            embeds: [successEmbed('Ticket Assumido', `<@${interaction.user.id}> assumiu este atendimento. As respostas automáticas da IA foram pausadas.`)],
          });
          return;
        }

        if (action === 'summarize') {
          await interaction.deferReply();
          const summary = await ctx.ticketService.summarizeTicket(ticket);
          return interaction.editReply({
            embeds: [baseEmbed().setTitle(`📝 Resumo do Ticket #${ticket.id}`).setDescription(truncate(summary, 4000))],
          });
        }

        if (action === 'escalate') {
          await interaction.deferReply({ ephemeral: true });
          await ctx.ticketService.escalateTicket(ticket, interaction.channel, settings);
          return interaction.editReply({ embeds: [successEmbed('Equipe Acionada', 'Seu ticket foi encaminhado para atendimento humano.')] });
        }

        if (action === 'close') {
          const allowed =
            ticket.owner_id === interaction.user.id ||
            isGuildStaff(interaction.member, settings.staff_role_ids) ||
            interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);
          if (!allowed) {
            return interaction.reply({ embeds: [errorEmbed('Sem Permissão', 'Apenas o dono do ticket ou a staff podem fechá-lo.')], ephemeral: true });
          }
          await interaction.reply({ embeds: [infoEmbed('Fechando Ticket', 'Gerando transcrição e encerrando este canal...')] });
          await ctx.ticketService.closeTicket(ticket, interaction.channel, interaction.user, settings);
          return;
        }
      }

      // ---- Poll Votes ----
      if (interaction.isButton() && interaction.customId.startsWith('poll:vote:')) {
        const [, , pollId, optIdx] = interaction.customId.split(':');
        const poll = await ctx.repos.community.getPollById(pollId);
        if (!poll || poll.closed) {
          return interaction.reply({ embeds: [errorEmbed('Enquete Encerrada', 'Esta enquete não está mais aceitando votos.')], ephemeral: true });
        }
        const results = await ctx.repos.community.votePoll(pollId, interaction.user.id, Number(optIdx));
        await interaction.update(buildPollPayload(results));
        return;
      }

      // ---- Quiz Answers ----
      if (interaction.isButton() && interaction.customId.startsWith('quiz:answer:')) {
        const [, , quizId, optIdx] = interaction.customId.split(':');
        const res = await ctx.quizManager.answerQuiz(interaction.guildId, interaction.user.id, quizId, optIdx);
        if (res.disableButtons) {
          return interaction.update({ embeds: [res.embed], components: [] });
        }
        return interaction.reply({ embeds: [res.embed], ephemeral: res.ephemeral !== false });
      }

      // ---- Rock Paper Scissors ----
      if (interaction.isButton() && interaction.customId.startsWith('game:rps:')) {
        const choice = interaction.customId.split(':')[2];
        const result = playRps(choice);
        if (result.outcome === 'win' && interaction.guildId) {
          const u = await ctx.repos.users.ensure(interaction.guildId, interaction.user.id);
          await ctx.repos.users.update(interaction.guildId, interaction.user.id, { coins: u.coins + 20 });
        }
        return interaction.update({ embeds: [ctx.gameManager.formatRpsResult(result, interaction.user.id)], components: [] });
      }
    } catch (err) {
      ctx.log.error('Erro ao processar interação', err);
      await safeReply(interaction, {
        embeds: [errorEmbed('Ops! Algo deu errado', formatUserError(err))],
        ephemeral: true,
      });
    }
  });
}

async function safeReply(interaction, payload) {
  try {
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(payload);
    } else {
      await interaction.reply(payload);
    }
  } catch {
    // Interaction already expired or unreachable
  }
}
