import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { BRAND } from '../../config/constants.js';
import { baseEmbed, successEmbed, errorEmbed } from '../../utils/embeds.js';
import { QUIZ_BANK } from '../fun/data.js';
import { truncate } from '../../utils/text.js';

export class QuizManager {
  constructor(repos, xpService) {
    this.repos = repos;
    this.xpService = xpService;
    this.activeQuizzes = new Map(); // quizId -> { question, options, correctIndex, answeredBy: Set, channelId, createdAt }
    this.counter = 1;
  }

  createQuiz(channelId, customQuiz = null) {
    const item = customQuiz || QUIZ_BANK[Math.floor(Math.random() * QUIZ_BANK.length)];
    const quizId = `q${Date.now().toString(36)}${this.counter++}`;
    const state = {
      id: quizId,
      channelId,
      question: item.question,
      options: item.options,
      correctIndex: item.answer,
      category: item.category || 'Geral',
      winnerId: null,
      createdAt: Date.now(),
    };
    this.activeQuizzes.set(quizId, state);

    // Auto-expire quiz after 5 minutes
    setTimeout(() => this.activeQuizzes.delete(quizId), 5 * 60_000).unref?.();
    return state;
  }

  buildQuizPayload(state) {
    const labels = ['A', 'B', 'C', 'D'];
    const embed = baseEmbed(BRAND.COLOR_PRIMARY)
      .setTitle(`🧠 Quiz VØRTEX — ${state.category}`)
      .setDescription(
        `**${state.question}**\n\n` +
          state.options.map((opt, idx) => `**${labels[idx]}.** ${opt}`).join('\n') +
          '\n\n🏆 Primeiro a acertar ganha **+40 XP** e **+35 moedas**!'
      );

    const row = new ActionRowBuilder().addComponents(
      state.options.map((opt, idx) =>
        new ButtonBuilder()
          .setCustomId(`quiz:answer:${state.id}:${idx}`)
          .setLabel(`${labels[idx]}: ${truncate(opt, 50)}`)
          .setStyle(ButtonStyle.Secondary)
      )
    );

    return { embeds: [embed], components: [row] };
  }

  async answerQuiz(guildId, userId, quizId, chosenIndex) {
    const state = this.activeQuizzes.get(quizId);
    if (!state) {
      return { ok: false, expired: true, embed: errorEmbed('Quiz Expirado', 'Este quiz já foi encerrado ou expirou.') };
    }
    if (state.winnerId) {
      return { ok: false, alreadyWon: true, embed: errorEmbed('Quiz Encerrado', `Esse quiz já foi vencido por <@${state.winnerId}>!`) };
    }

    const correct = Number(chosenIndex) === Number(state.correctIndex);
    if (!correct) {
      return {
        ok: true,
        correct: false,
        ephemeral: true,
        embed: errorEmbed('Ops, quase!', `Essa não era a resposta certa. Tente outro quiz com \`/quiz\` ou \`vquiz\`!`),
      };
    }

    state.winnerId = userId;
    const user = await this.repos.users.ensure(guildId, userId);
    await this.repos.users.update(guildId, userId, {
      quiz_wins: user.quiz_wins + 1,
      coins: user.coins + 35,
    });
    const xpRes = await this.xpService.grantXp(guildId, userId, 40);
    this.activeQuizzes.delete(quizId);

    const rightText = state.options[state.correctIndex];
    const embed = successEmbed(
      'Resposta Correta!',
      `<@${userId}> acertou o quiz!\n\n**Pergunta:** ${state.question}\n**Resposta:** ${rightText}\n**Recompensa:** +40 XP • +35 moedas${
        xpRes.leveledUp ? `\n🎉 Subiu para o **nível ${xpRes.newLevel}**!` : ''
      }`
    );

    return { ok: true, correct: true, ephemeral: false, disableButtons: true, embed };
  }
}
