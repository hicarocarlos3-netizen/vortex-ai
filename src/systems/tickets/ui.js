import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
} from 'discord.js';
import { BRAND, TICKET_CATEGORIES } from '../../config/constants.js';
import { baseEmbed } from '../../utils/embeds.js';

export function buildTicketPanelPayload() {
  const embed = baseEmbed(BRAND.COLOR_TICKET)
    .setTitle('🎫 Central de Atendimento — VØRTEX AI')
    .setDescription(
      [
        'Precisa de ajuda? Selecione a categoria abaixo para abrir um **ticket privado**.',
        '',
        '• 🤖 **Atendimento Inteligente:** Nossa IA identifica seu assunto, responde dúvidas e organiza o caso.',
        '• 🧑‍💼 **Equipe Humana:** Casos sensíveis, denúncias e assuntos **financeiros** são encaminhados diretamente para a staff.',
        '• 📝 **Resumo Automático:** A equipe recebe um resumo claro da sua conversa.',
      ].join('\n')
    );

  const select = new StringSelectMenuBuilder()
    .setCustomId('ticket:open_select')
    .setPlaceholder('Selecione o assunto do seu atendimento...')
    .addOptions(
      Object.values(TICKET_CATEGORIES).map((cat) => ({
        label: cat.label,
        value: cat.id,
        emoji: cat.emoji,
        description: cat.financial
          ? 'Revisão obrigatória pela equipe humana'
          : `Abrir ticket de ${cat.label.toLowerCase()}`,
      }))
    );

  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(select)],
  };
}

export function buildTicketControlButtons(ticket) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`ticket:claim:${ticket.id}`)
      .setLabel(ticket.claimed_by ? 'Assumido' : 'Assumir')
      .setEmoji('🙋')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(Boolean(ticket.claimed_by)),
    new ButtonBuilder()
      .setCustomId(`ticket:summarize:${ticket.id}`)
      .setLabel('Resumir')
      .setEmoji('📝')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`ticket:escalate:${ticket.id}`)
      .setLabel('Chamar Staff')
      .setEmoji('🧑‍💼')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`ticket:close:${ticket.id}`)
      .setLabel('Fechar Ticket')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger)
  );
}
