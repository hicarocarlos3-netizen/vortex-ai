import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { BRAND } from '../../config/constants.js';
import { baseEmbed, successEmbed, errorEmbed } from '../../utils/embeds.js';

export function playRps(playerChoice) {
  const choices = ['pedra', 'papel', 'tesoura'];
  const emojis = { pedra: '🪨', papel: '📄', tesoura: '✂️' };
  const botChoice = choices[Math.floor(Math.random() * choices.length)];

  let outcome = 'draw';
  if (playerChoice === botChoice) outcome = 'draw';
  else if (
    (playerChoice === 'pedra' && botChoice === 'tesoura') ||
    (playerChoice === 'papel' && botChoice === 'pedra') ||
    (playerChoice === 'tesoura' && botChoice === 'papel')
  ) {
    outcome = 'win';
  } else {
    outcome = 'lose';
  }

  return {
    playerChoice,
    botChoice,
    playerEmoji: emojis[playerChoice],
    botEmoji: emojis[botChoice],
    outcome,
  };
}

export class GameManager {
  constructor() {
    this.guessGames = new Map(); // channelId -> { secret, tries, maxTries }
  }

  startGuessGame(channelId, max = 100) {
    const secret = Math.floor(Math.random() * max) + 1;
    const state = { secret, tries: 0, maxTries: 7, max };
    this.guessGames.set(channelId, state);
    return state;
  }

  guess(channelId, number) {
    const state = this.guessGames.get(channelId);
    if (!state) return null;
    const n = Number(number);
    state.tries += 1;

    if (n === state.secret) {
      this.guessGames.delete(channelId);
      return { status: 'win', tries: state.tries, secret: state.secret };
    }
    if (state.tries >= state.maxTries) {
      this.guessGames.delete(channelId);
      return { status: 'lose', tries: state.tries, secret: state.secret };
    }
    return {
      status: 'continue',
      hint: n < state.secret ? 'MAIOR ⬆️' : 'MENOR ⬇️',
      remaining: state.maxTries - state.tries,
    };
  }

  buildRpsPrompt() {
    return {
      embeds: [
        baseEmbed(BRAND.COLOR_FUN)
          .setTitle('🎮 Pedra, Papel ou Tesoura')
          .setDescription('Escolha sua jogada nos botões abaixo!'),
      ],
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('game:rps:pedra').setLabel('Pedra').setEmoji('🪨').setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId('game:rps:papel').setLabel('Papel').setEmoji('📄').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId('game:rps:tesoura').setLabel('Tesoura').setEmoji('✂️').setStyle(ButtonStyle.Danger)
        ),
      ],
    };
  }

  formatRpsResult(result, userId) {
    if (result.outcome === 'win') {
      return successEmbed(
        'Você Venceu!',
        `<@${userId}> jogou ${result.playerEmoji} **${result.playerChoice}** e eu joguei ${result.botEmoji} **${result.botChoice}**! Parabéns — **+20 moedas**!`
      );
    }
    if (result.outcome === 'lose') {
      return errorEmbed(
        'Dessa vez eu levei!',
        `<@${userId}> jogou ${result.playerEmoji} **${result.playerChoice}** e eu joguei ${result.botEmoji} **${result.botChoice}**. Quer revanche?`
      );
    }
    return baseEmbed(BRAND.COLOR_INFO)
      .setTitle('🤝 Empate!')
      .setDescription(`Ambos jogaram ${result.playerEmoji} **${result.playerChoice}**! Mentes brilhantes pensam igual.`);
  }
}
