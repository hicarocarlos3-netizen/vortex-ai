import { AttachmentBuilder, ChannelType, PermissionFlagsBits } from 'discord.js';
import { BRAND, TICKET_CATEGORIES } from '../../config/constants.js';
import { baseEmbed, warningEmbed } from '../../utils/embeds.js';
import { splitMessage, truncate } from '../../utils/text.js';
import { classifyTicketMessage, FINANCIAL_SAFETY_NOTICE } from './guardrails.js';
import { buildTicketControlButtons } from './ui.js';
import { buildSummaryPrompt } from '../../ai/prompts.js';

export function buildTranscriptText(ticket, messages) {
  const header = [
    `=== TRANSCRIÇÃO DO TICKET #${ticket.id} ===`,
    `Servidor ID: ${ticket.guild_id}`,
    `Dono ID: ${ticket.owner_id}`,
    `Categoria: ${ticket.category} | Prioridade: ${ticket.priority}`,
    `Assunto: ${ticket.subject}`,
    `Financeiro: ${ticket.financial_flag ? 'SIM (Revisão Humana Obrigatória)' : 'Não'}`,
    `Assumido por: ${ticket.claimed_by || 'Ninguém'}`,
    `Status: ${ticket.status}`,
    `Aberto em: ${ticket.created_at}`,
    `Fechado em: ${ticket.closed_at || new Date().toISOString()}`,
    `Resumo: ${ticket.summary || 'Sem resumo gerado.'}`,
    '==========================================',
    '',
  ].join('\n');

  const body = messages
    .map((m) => `[${m.created_at}] ${m.author_tag}${m.is_bot ? ' [BOT]' : ''}: ${m.content}`)
    .join('\n');

  return `${header}${body}\n`;
}

export class TicketService {
  constructor({ repos, aiEngine, log }) {
    this.repos = repos;
    this.aiEngine = aiEngine;
    this.log = log?.child?.('tickets') ?? log;
  }

  async openTicket({ guild, user, categoryId = 'suporte', initialSubject = '' }) {
    const existing = await this.repos.tickets.getOpenByOwner(guild.id, user.id);
    if (existing.length >= 2) {
      return { ok: false, error: `Você já possui ${existing.length} tickets abertos. Feche um antes de abrir outro.` };
    }

    const settings = await this.repos.guilds.ensure(guild.id);
    const cat = TICKET_CATEGORIES[categoryId] || TICKET_CATEGORIES.suporte;
    const classified = initialSubject ? classifyTicketMessage(initialSubject, cat.id) : {
      category: cat.id,
      priority: cat.priority,
      isFinancial: cat.financial,
      needsHuman: cat.financial || cat.id === 'denuncia',
    };

    const safeName = user.username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'membro';
    const channelName = `ticket-${classified.category}-${safeName}`;

    const permissionOverwrites = [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
          PermissionFlagsBits.EmbedLinks,
        ],
      },
      {
        id: guild.members.me.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.EmbedLinks,
          PermissionFlagsBits.AttachFiles,
        ],
      },
    ];

    for (const roleId of settings.staff_role_ids || []) {
      if (guild.roles.cache.has(roleId)) {
        permissionOverwrites.push({
          id: roleId,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles,
          ],
        });
      }
    }

    const channel = await guild.channels.create({
      name: channelName,
      type: ChannelType.GuildText,
      parent: settings.ticket_category_id && guild.channels.cache.has(settings.ticket_category_id)
        ? settings.ticket_category_id
        : undefined,
      topic: `Ticket VØRTEX AI • Dono: ${user.id} • Categoria: ${classified.category}`,
      permissionOverwrites,
    });

    const ticket = await this.repos.tickets.create({
      guildId: guild.id,
      channelId: channel.id,
      ownerId: user.id,
      category: classified.category,
      subject: truncate(initialSubject || cat.label, 120),
      priority: classified.priority,
      financialFlag: classified.isFinancial,
    });

    const staffMentions = (settings.staff_role_ids || [])
      .filter((id) => guild.roles.cache.has(id))
      .map((id) => `<@&${id}>`)
      .join(' ');

    const welcomeEmbed = baseEmbed(classified.isFinancial ? BRAND.COLOR_WARNING : BRAND.COLOR_TICKET)
      .setTitle(`${cat.emoji} Ticket #${ticket.id} — ${cat.label}`)
      .setDescription(
        [
          `Olá, <@${user.id}>! Descreva seu problema ou dúvida com o máximo de detalhes.`,
          '',
          `**Categoria:** ${cat.label}`,
          `**Prioridade:** ${classified.priority.toUpperCase()}`,
          `**Assunto:** ${ticket.subject}`,
          classified.isFinancial
            ? `\n${FINANCIAL_SAFETY_NOTICE}`
            : settings.ticket_ai_enabled
              ? '\n🤖 O **VØRTEX AI** está ativo neste ticket para te orientar rapidamente. Se precisar de um atendente humano, clique em **Chamar Staff**.'
              : '\n🧑‍💼 Aguarde, nossa equipe irá te responder em breve.',
        ].join('\n')
      );

    await channel.send({
      content: classified.needsHuman && staffMentions ? `<@${user.id}> ${staffMentions}` : `<@${user.id}>`,
      embeds: [welcomeEmbed],
      components: [buildTicketControlButtons(ticket)],
    });

    await this.repos.analytics.track('ticket_opened', { guildId: guild.id, userId: user.id, meta: { category: classified.category } });
    return { ok: true, ticket, channel };
  }

  async handleMessage(message, guildSettings) {
    const ticket = await this.repos.tickets.getByChannel(message.channelId);
    if (!ticket || ticket.status !== 'open') return false;

    await this.repos.tickets.addMessage({
      ticketId: ticket.id,
      authorId: message.author.id,
      authorTag: message.author.tag || message.author.username,
      isBot: message.author.bot,
      content: message.content || '[Anexo]',
    });

    if (message.author.bot) return true;

    const classification = classifyTicketMessage(message.content, ticket.category);
    const updates = {};
    let triggeredFinancialAlert = false;
    let triggeredEscalation = false;

    if (classification.isFinancial && !ticket.financial_flag) {
      updates.financial_flag = true;
      updates.category = 'financeiro';
      updates.priority = 'alta';
      triggeredFinancialAlert = true;
    } else if (classification.category !== ticket.category && ticket.category === 'outro') {
      updates.category = classification.category;
    }
    if (classification.priority === 'alta' && ticket.priority !== 'alta') {
      updates.priority = 'alta';
    }
    if (ticket.subject === 'Atendimento Geral' || ticket.subject === TICKET_CATEGORIES[ticket.category]?.label) {
      if ((message.content || '').trim().length >= 8) {
        updates.subject = truncate(message.content.trim(), 90);
      }
    }
    if (classification.needsHuman && !ticket.claimed_by) {
      triggeredEscalation = true;
    }

    const refreshed = Object.keys(updates).length > 0
      ? await this.repos.tickets.update(ticket.id, updates)
      : ticket;

    if (triggeredFinancialAlert) {
      const staffMentions = (guildSettings.staff_role_ids || []).map((id) => `<@&${id}>`).join(' ');
      await message.channel.send({
        content: staffMentions || undefined,
        embeds: [warningEmbed('Revisão Financeira Obrigatória', FINANCIAL_SAFETY_NOTICE)],
      });
    } else if (triggeredEscalation && classification.category === 'denuncia') {
      const staffMentions = (guildSettings.staff_role_ids || []).map((id) => `<@&${id}>`).join(' ');
      await message.channel.send({
        content: staffMentions || undefined,
        embeds: [
          warningEmbed(
            'Encaminhamento Automático',
            `Detectei que este caso precisa de atenção humana (${classification.reason}). A equipe foi notificada.`
          ),
        ],
      });
    }

    // If AI is paused (claimed/escalated to human) or disabled in guild settings, do not auto-reply
    if (!guildSettings.ticket_ai_enabled || refreshed.ai_paused) {
      return true;
    }

    // Respond with AI inside ticket
    try {
      await message.channel.sendTyping();
      const res = await this.aiEngine.chat({
        guildId: message.guild.id,
        channelId: message.channelId,
        userId: message.author.id,
        authorName: message.author.displayName || message.author.username,
        guildName: message.guild.name,
        channelName: message.channel.name,
        prompt: message.content || 'O usuário enviou um anexo sem texto.',
        mode: 'ticket',
        personalityId: guildSettings.ai_personality,
        customPrompt: guildSettings.ai_custom_prompt,
        useMemory: true,
        memoryLimit: Math.min(20, guildSettings.memory_limit || 18),
        faq: guildSettings.ticket_faq || [],
        ticketInfo: refreshed,
      });

      const chunks = splitMessage(res.text);
      for (const chunk of chunks) {
        const sent = await message.reply({
          content: chunk,
          allowedMentions: { parse: ['users'] },
        });
        await this.repos.tickets.addMessage({
          ticketId: refreshed.id,
          authorId: message.client.user.id,
          authorTag: 'VØRTEX AI',
          isBot: true,
          content: sent.content,
        });
      }
    } catch (err) {
      this.log?.warn(`Erro ao responder ticket #${refreshed.id} com IA`, err.message);
      await message.channel.send({
        embeds: [
          warningEmbed(
            'IA Temporariamente Indisponível',
            'Recebi sua mensagem e ela foi registrada! Um membro da equipe poderá te atender normalmente.'
          ),
        ],
      });
    }

    return true;
  }

  async summarizeTicket(ticket) {
    const messages = await this.repos.tickets.getMessages(ticket.id, 150);
    if (messages.length === 0) {
      return 'Ainda não há mensagens registradas neste ticket para resumir.';
    }

    try {
      const promptMsgs = buildSummaryPrompt(
        messages.map((m) => ({
          role: m.is_bot ? 'assistant' : 'user',
          author_name: m.author_tag,
          content: m.content,
        }))
      );
      const res = await this.aiEngine.rawComplete({
        messages: promptMsgs,
        temperature: 0.25,
        maxTokens: 600,
      });
      await this.repos.tickets.update(ticket.id, { summary: res.text });
      return res.text;
    } catch {
      // Deterministic fallback summary when no AI key is available
      const userMsgs = messages.filter((m) => !m.is_bot);
      const summary = [
        `• **Mensagens totais:** ${messages.length} (${userMsgs.length} de membros)`,
        `• **Categoria / Prioridade:** ${ticket.category} / ${ticket.priority}`,
        `• **Sinalização financeira:** ${ticket.financial_flag ? 'SIM — revisão humana obrigatória' : 'Não'}`,
        `• **Primeira solicitação:** ${truncate(userMsgs[0]?.content || 'N/A', 200)}`,
        `• **Última mensagem:** ${truncate(userMsgs.at(-1)?.content || 'N/A', 200)}`,
      ].join('\n');
      await this.repos.tickets.update(ticket.id, { summary });
      return summary;
    }
  }

  async escalateTicket(ticket, channel, guildSettings) {
    const updated = await this.repos.tickets.update(ticket.id, {
      ai_paused: true,
      priority: ticket.priority === 'baixa' ? 'normal' : 'alta',
    });
    const summary = await this.summarizeTicket(updated);
    const staffMentions = (guildSettings.staff_role_ids || []).map((id) => `<@&${id}>`).join(' ');
    await channel.send({
      content: staffMentions || undefined,
      embeds: [
        baseEmbed(BRAND.COLOR_WARNING)
          .setTitle(`🧑‍💼 Ticket #${ticket.id} Encaminhado para Equipe Humana`)
          .setDescription(
            [
              'As respostas automáticas da IA foram **pausadas** para que a equipe assuma diretamente.',
              ticket.financial_flag ? `\n${FINANCIAL_SAFETY_NOTICE}\n` : '',
              `**Resumo para a equipe:**\n${truncate(summary, 3000)}`,
            ].join('\n')
          ),
      ],
    });
    return updated;
  }

  async closeTicket(ticket, channel, closedByUser, guildSettings) {
    const summary = ticket.summary || (await this.summarizeTicket(ticket));
    const closedAt = new Date().toISOString();
    const updated = await this.repos.tickets.update(ticket.id, {
      status: 'closed',
      closed_at: closedAt,
      summary,
    });
    const messages = await this.repos.tickets.getMessages(ticket.id, 500);
    const transcript = buildTranscriptText(updated, messages);
    const attachment = new AttachmentBuilder(Buffer.from(transcript, 'utf8'), {
      name: `ticket-${ticket.id}-transcricao.txt`,
    });

    const logChannelId = guildSettings.ticket_log_channel_id || guildSettings.log_channel_id;
    if (logChannelId) {
      const logChannel = channel.guild.channels.cache.get(logChannelId);
      if (logChannel?.isTextBased()) {
        await logChannel.send({
          embeds: [
            baseEmbed(BRAND.COLOR_TICKET)
              .setTitle(`🔒 Ticket #${ticket.id} Fechado`)
              .addFields(
                { name: 'Dono', value: `<@${ticket.owner_id}>`, inline: true },
                { name: 'Fechado por', value: `<@${closedByUser.id}>`, inline: true },
                { name: 'Categoria', value: ticket.category, inline: true },
                { name: 'Financeiro?', value: ticket.financial_flag ? 'Sim ⚠️' : 'Não', inline: true },
                { name: 'Resumo', value: truncate(summary, 1000) }
              ),
          ],
          files: [attachment],
        }).catch(() => {});
      }
    }

    await this.repos.analytics.track('ticket_closed', { guildId: channel.guild.id, userId: closedByUser.id });
    setTimeout(() => {
      channel.delete(`Ticket #${ticket.id} fechado por ${closedByUser.tag}`).catch(() => {});
    }, 3500);

    return updated;
  }
}
