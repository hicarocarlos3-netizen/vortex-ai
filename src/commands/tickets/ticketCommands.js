import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { TICKET_CATEGORIES } from '../../config/constants.js';
import { buildTicketPanelPayload } from '../../systems/tickets/ui.js';
import { baseEmbed, errorEmbed, infoEmbed, successEmbed } from '../../utils/embeds.js';
import { isGuildAdmin, isGuildStaff } from '../../utils/permissions.js';
import { truncate } from '../../utils/text.js';

export function buildTicketCommands() {
  return [
    {
      category: 'tickets',
      data: new SlashCommandBuilder()
        .setName('ticket')
        .setDescription('Sistema completo de tickets com atendimento inteligente por IA.')
        .setDMPermission(false)
        .addSubcommand((s) => s.setName('painel').setDescription('Envia o painel interativo de abertura de tickets (Admin).'))
        .addSubcommand((s) =>
          s
            .setName('abrir')
            .setDescription('Abre um novo ticket de atendimento.')
            .addStringOption((o) =>
              o
                .setName('categoria')
                .setDescription('Categoria do atendimento')
                .addChoices(...Object.values(TICKET_CATEGORIES).map((c) => ({ name: `${c.emoji} ${c.label}`, value: c.id })))
            )
            .addStringOption((o) => o.setName('assunto').setDescription('Resumo rápido do seu problema').setMaxLength(120))
        )
        .addSubcommand((s) => s.setName('resumo').setDescription('Gera um resumo automático deste ticket para a equipe.'))
        .addSubcommand((s) => s.setName('encaminhar').setDescription('Encaminha este ticket para atendimento humano e pausa a IA.'))
        .addSubcommand((s) => s.setName('fechar').setDescription('Fecha este ticket e envia a transcrição nos logs.'))
        .addSubcommand((s) =>
          s
            .setName('faq-add')
            .setDescription('Adiciona uma pergunta/resposta na FAQ usada pela IA nos tickets (Admin).')
            .addStringOption((o) => o.setName('pergunta').setDescription('Pergunta frequente').setRequired(true))
            .addStringOption((o) => o.setName('resposta').setDescription('Resposta oficial').setRequired(true))
        )
        .addSubcommand((s) => s.setName('faq-listar').setDescription('Lista a FAQ configurada para os tickets.'))
        .addSubcommand((s) =>
          s
            .setName('faq-remover')
            .setDescription('Remove um item da FAQ pelo número (Admin).')
            .addIntegerOption((o) => o.setName('numero').setDescription('Número da pergunta').setRequired(true).setMinValue(1))
        )
        .addSubcommand((s) =>
          s
            .setName('config')
            .setDescription('Configura a categoria e logs de tickets (Admin).')
            .addChannelOption((o) => o.setName('categoria').setDescription('Categoria Discord onde os tickets serão criados'))
            .addChannelOption((o) => o.setName('logs').setDescription('Canal de logs/transcrições de tickets'))
            .addBooleanOption((o) => o.setName('ia_ativa').setDescription('Ativar/desativar IA automática nos tickets'))
        ),
      async execute(interaction, ctx) {
        const sub = interaction.options.getSubcommand();
        const settings = await ctx.repos.guilds.ensure(interaction.guildId);

        if (sub === 'painel') {
          if (!isGuildAdmin(interaction.member)) {
            return interaction.reply({ embeds: [errorEmbed('Apenas Admin', 'Apenas administradores podem publicar o painel de tickets.')], ephemeral: true });
          }
          await interaction.channel.send(buildTicketPanelPayload());
          return interaction.reply({ embeds: [successEmbed('Painel Criado', 'O painel de abertura de tickets foi enviado neste canal!')], ephemeral: true });
        }

        if (sub === 'abrir') {
          await interaction.deferReply({ ephemeral: true });
          const categoryId = interaction.options.getString('categoria') || 'suporte';
          const assunto = interaction.options.getString('assunto') || '';
          const res = await ctx.ticketService.openTicket({
            guild: interaction.guild,
            user: interaction.user,
            categoryId,
            initialSubject: assunto,
          });
          if (!res.ok) return interaction.editReply({ embeds: [errorEmbed('Erro', res.error)] });
          return interaction.editReply({ embeds: [successEmbed('Ticket Aberto!', `Seu ticket foi criado em <#${res.channel.id}>.`)] });
        }

        if (sub === 'faq-listar') {
          const faq = settings.ticket_faq || [];
          if (!faq.length) {
            return interaction.reply({ embeds: [infoEmbed('FAQ Vazia', 'Nenhuma FAQ cadastrada. Admins podem usar `/ticket faq-add`.')], ephemeral: true });
          }
          const list = faq.map((f, i) => `**${i + 1}.** ${f.q}\n→ ${f.a}`).join('\n\n');
          return interaction.reply({ embeds: [infoEmbed('FAQ dos Tickets', truncate(list, 4000))], ephemeral: true });
        }

        if (sub === 'faq-add') {
          if (!isGuildAdmin(interaction.member)) {
            return interaction.reply({ embeds: [errorEmbed('Apenas Admin', 'Permissão insuficiente.')], ephemeral: true });
          }
          const q = interaction.options.getString('pergunta', true);
          const a = interaction.options.getString('resposta', true);
          const faq = [...(settings.ticket_faq || []), { q, a }];
          await ctx.repos.guilds.update(interaction.guildId, { ticket_faq: faq });
          return interaction.reply({ embeds: [successEmbed('FAQ Atualizada', `Pergunta #${faq.length} adicionada!`)], ephemeral: true });
        }

        if (sub === 'faq-remover') {
          if (!isGuildAdmin(interaction.member)) {
            return interaction.reply({ embeds: [errorEmbed('Apenas Admin', 'Permissão insuficiente.')], ephemeral: true });
          }
          const idx = interaction.options.getInteger('numero', true) - 1;
          const faq = [...(settings.ticket_faq || [])];
          if (idx < 0 || idx >= faq.length) {
            return interaction.reply({ embeds: [errorEmbed('Número Inválido', 'Esse item não existe na FAQ.')], ephemeral: true });
          }
          faq.splice(idx, 1);
          await ctx.repos.guilds.update(interaction.guildId, { ticket_faq: faq });
          return interaction.reply({ embeds: [successEmbed('Item Removido', 'Pergunta removida da FAQ com sucesso.')], ephemeral: true });
        }

        if (sub === 'config') {
          if (!isGuildAdmin(interaction.member)) {
            return interaction.reply({ embeds: [errorEmbed('Apenas Admin', 'Permissão insuficiente.')], ephemeral: true });
          }
          const cat = interaction.options.getChannel('categoria');
          const logs = interaction.options.getChannel('logs');
          const iaAtiva = interaction.options.getBoolean('ia_ativa');
          const patch = {};
          if (cat) patch.ticket_category_id = cat.id;
          if (logs) patch.ticket_log_channel_id = logs.id;
          if (iaAtiva !== null) patch.ticket_ai_enabled = iaAtiva;
          await ctx.repos.guilds.update(interaction.guildId, patch);
          return interaction.reply({ embeds: [successEmbed('Tickets Configurados', 'Configurações salvas com sucesso!')], ephemeral: true });
        }

        // Subcommands that require being inside a ticket channel
        const ticket = await ctx.repos.tickets.getByChannel(interaction.channelId);
        if (!ticket || ticket.status !== 'open') {
          return interaction.reply({ embeds: [errorEmbed('Canal Inválido', 'Use este comando dentro de um ticket aberto.')], ephemeral: true });
        }

        if (sub === 'resumo') {
          await interaction.deferReply();
          const summary = await ctx.ticketService.summarizeTicket(ticket);
          return interaction.editReply({
            embeds: [baseEmbed().setTitle(`📝 Resumo do Ticket #${ticket.id}`).setDescription(truncate(summary, 4000))],
          });
        }

        if (sub === 'encaminhar') {
          await interaction.deferReply({ ephemeral: true });
          await ctx.ticketService.escalateTicket(ticket, interaction.channel, settings);
          return interaction.editReply({ embeds: [successEmbed('Encaminhado', 'A equipe humana foi chamada e a IA foi pausada.')] });
        }

        if (sub === 'fechar') {
          const allowed =
            ticket.owner_id === interaction.user.id ||
            isGuildStaff(interaction.member, settings.staff_role_ids) ||
            interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);
          if (!allowed) {
            return interaction.reply({ embeds: [errorEmbed('Sem Permissão', 'Apenas o dono do ticket ou a staff podem fechá-lo.')], ephemeral: true });
          }
          await interaction.reply({ embeds: [infoEmbed('Fechando Ticket', 'Gerando transcrição e encerrando este canal em instantes...')] });
          await ctx.ticketService.closeTicket(ticket, interaction.channel, interaction.user, settings);
        }
      },
    },
  ];
}
