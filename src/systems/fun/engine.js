import { BRAND, PERSONALITIES } from '../../config/constants.js';
import { fetchActionGif, fetchRandomMeme } from '../../integrations/media.js';
import { baseEmbed, errorEmbed, funEmbed, successEmbed } from '../../utils/embeds.js';
import { isGuildAdmin } from '../../utils/permissions.js';
import {
  DARES,
  EIGHT_BALL_ANSWERS,
  FORTUNES,
  JOKES,
  PERSONALITY_READINGS,
  ROULETTE_OUTCOMES,
  TEXT_MEMES,
  TRUTHS,
  deterministicScore,
  pickRandom,
} from './data.js';
import { getFunDef, validateVTarget } from './vParser.js';
import { xpRequiredForLevel } from '../community/xp.js';

function meterBar(score) {
  const filled = Math.round(score / 10);
  return '█'.repeat(filled) + '░'.repeat(Math.max(0, 10 - filled));
}

const ACTION_COPY = {
  beijar: { title: '💋 Beijo!', verb: (a, b) => `**${a}** deu um beijo carinhoso em **${b}**! 💖` },
  abracar: { title: '🤗 Abraço Apertado!', verb: (a, b) => `**${a}** deu um abraço bem apertado em **${b}**! 🫂` },
  tapa: { title: '👋 Tapinha!', verb: (a, b) => `**${a}** deu um tapa cinematográfico em **${b}**! 💥` },
  carinho: { title: '🥰 Carinho!', verb: (a, b) => `**${a}** fez carinho em **${b}**! Que fofura! 💕` },
  cafune: { title: '😴 Cafuné!', verb: (a, b) => `**${a}** fez um cafuné bem gostoso em **${b}**! ✨` },
  dancar: { title: '💃 Hora de Dançar!', verb: (a, b) => `**${a}** puxou **${b}** para a pista de dança! 🎶` },
  comemorar: { title: '🎉 Comemoração!', verb: (a, b) => `**${a}** está comemorando em grande estilo com **${b}**! 🥳` },
  cumprimentar: { title: '👋 Cumprimento!', verb: (a, b) => `**${a}** cumprimentou **${b}** com toda a energia! ✨` },
};

export class FunEngine {
  constructor({ repos, quizManager, fetchImpl = fetch }) {
    this.repos = repos;
    this.quizManager = quizManager;
    this.fetchImpl = fetchImpl;
  }

  /**
   * Unified handler reused by BOTH Slash commands (/cmd) AND prefix V commands (vcmd).
   */
  async execute(commandName, { guildId, channelId, author, member = null, target = null, secondTarget = null, text = '', via = 'slash' }) {
    const def = getFunDef(commandName);
    if (!def) {
      return { embeds: [errorEmbed('Comando Inválido', `Comando de diversão \`${commandName}\` não encontrado.`)] };
    }

    const validation = validateVTarget({ def, authorId: author.id, target });
    if (!validation.ok) {
      return {
        embeds: [errorEmbed('Alvo Necessário', validation.message)],
        ephemeral: via === 'slash',
        rejected: true,
      };
    }

    const authorLabel = `<@${author.id}>`;
    const targetLabel = target ? `<@${target.id}>` : '';
    const extraClean = String(text || '').replace(/<@!?\d+>/g, '').trim();

    await this.repos?.analytics?.track?.(`fun_${def.name}`, {
      guildId,
      userId: author.id,
      meta: { via },
    });

    // Social GIF interaction actions
    if (ACTION_COPY[def.name]) {
      const copy = ACTION_COPY[def.name];
      const gif = await fetchActionGif(def.name, { repos: this.repos, fetchImpl: this.fetchImpl });
      const msg = `${copy.verb(authorLabel, targetLabel)}${extraClean ? `\n💬 *"${extraClean.slice(0, 180)}"*` : ''}`;
      return {
        embeds: [
          funEmbed(
            copy.title,
            msg,
            gif.url,
            `${via === 'v' ? `V-System (${def.vName})` : `/${def.name}`}${gif.source !== 'none' ? ` • ${gif.source}` : ''}`
          ),
        ],
      };
    }

    // Ship / Casal / Amizade
    if (def.name === 'ship' || def.name === 'casal' || def.name === 'amizade') {
      const personA = secondTarget ? target : author;
      const personB = secondTarget ? secondTarget : target;
      const score = deterministicScore(personA.id, personB.id, def.name);
      const gif = await fetchActionGif(def.name, { repos: this.repos, fetchImpl: this.fetchImpl });

      const titles = {
        ship: '💞 Termômetro do Ship',
        casal: '💑 Compatibilidade de Casal',
        amizade: '🤝 Nível de Amizade',
      };
      let verdict;
      if (score >= 85) verdict = def.name === 'amizade' ? 'Irmãos de alma! Parceria eterna! 🔥' : 'Ship mais que confirmado! Casamento marcado! 💍';
      else if (score >= 60) verdict = def.name === 'amizade' ? 'Amizade forte e cheia de resenha! ✨' : 'Tem muita química aí! Vale investir! 😍';
      else if (score >= 35) verdict = 'Potencial razoável — uma boa conversa pode mudar tudo! 😉';
      else verdict = 'Humm... melhor ficarem só no bom dia por enquanto! 😂';

      const nameA = (personA.displayName || personA.username || 'PessoaA').slice(0, 4);
      const nameB = (personB.displayName || personB.username || 'PessoaB').slice(-4);
      const shipName = def.name !== 'amizade' ? `\n**Nome do Ship:** \`${nameA}${nameB}\`` : '';

      return {
        embeds: [
          funEmbed(
            titles[def.name],
            `<@${personA.id}> + <@${personB.id}>${shipName}\n\n${meterBar(score)} **${score}%**\n${verdict}`,
            gif.url
          ),
        ],
      };
    }

    if (def.name === 'meme') {
      const meme = await fetchRandomMeme({ fetchImpl: this.fetchImpl });
      if (meme) {
        return { embeds: [funEmbed(`😂 ${meme.title}`, `Fonte: r/${meme.subreddit}`, meme.url)] };
      }
      return { embeds: [funEmbed('😂 Meme do Dia', pickRandom(TEXT_MEMES))] };
    }

    if (def.name === 'piada') {
      return { embeds: [funEmbed('🤣 Hora da Piada', pickRandom(JOKES))] };
    }

    if (def.name === 'sorte') {
      const pct = Math.floor(Math.random() * 101);
      return {
        embeds: [
          funEmbed(
            '🍀 Sua Sorte do Dia',
            `${authorLabel}, sua sorte hoje está em **${pct}%**!\n${meterBar(pct)}\n\n${pickRandom(FORTUNES)}`
          ),
        ],
      };
    }

    if (def.name === 'roleta') {
      const outcome = pickRandom(ROULETTE_OUTCOMES);
      if (outcome.coins > 0 && this.repos?.users && guildId) {
        const u = await this.repos.users.ensure(guildId, author.id);
        await this.repos.users.update(guildId, author.id, { coins: u.coins + outcome.coins });
      }
      return {
        embeds: [
          funEmbed(
            `🎰 Roleta VØRTEX — ${outcome.label}`,
            `${authorLabel} girou a roleta!\n\n${outcome.detail}`
          ),
        ],
      };
    }

    if (def.name === 'verdade') {
      return { embeds: [funEmbed('🎭 Verdade!', `${authorLabel}, responda com sinceridade:\n\n> **${pickRandom(TRUTHS)}**`)] };
    }

    if (def.name === 'desafio') {
      return { embeds: [funEmbed('🔥 Desafio!', `${authorLabel}, seu desafio é:\n\n> **${pickRandom(DARES)}**`)] };
    }

    if (def.name === 'quiz') {
      const state = this.quizManager.createQuiz(channelId);
      return this.quizManager.buildQuizPayload(state);
    }

    if (def.name === '8ball') {
      if (!extraClean) {
        return {
          embeds: [warningMsg('8Ball', `Faça uma pergunta! Ex: \`${via === 'v' ? 'v8ball' : '/8ball'} vou passar de ano?\``)],
        };
      }
      return {
        embeds: [
          funEmbed(
            '🎱 Bola 8 Mágica',
            `**Pergunta de ${authorLabel}:** ${extraClean}\n**Resposta:** ${pickRandom(EIGHT_BALL_ANSWERS)}`
          ),
        ],
      };
    }

    if (def.name === 'rank') {
      const who = target || author;
      const userData = await this.repos.users.ensure(guildId, who.id);
      const pos = await this.repos.users.getRank(guildId, who.id);
      const curFloor = xpRequiredForLevel(userData.level);
      const nextCeil = xpRequiredForLevel(userData.level + 1);
      const progress = Math.max(0, Math.min(100, Math.round(((userData.xp - curFloor) / Math.max(1, nextCeil - curFloor)) * 100)));

      return {
        embeds: [
          baseEmbed(BRAND.COLOR_PRIMARY)
            .setTitle(`🏆 Rank de ${who.displayName || who.username}`)
            .setThumbnail(who.displayAvatarURL?.() || null)
            .addFields(
              { name: 'Posição', value: `#${pos}`, inline: true },
              { name: 'Nível', value: `${userData.level}`, inline: true },
              { name: 'XP', value: `${userData.xp} / ${nextCeil}`, inline: true },
              { name: 'Moedas', value: `🪙 ${userData.coins}`, inline: true },
              { name: 'Reputação', value: `⭐ ${userData.reputation}`, inline: true },
              { name: 'Quizzes Vencidos', value: `🧠 ${userData.quiz_wins}`, inline: true },
              { name: 'Progresso para o próximo nível', value: `${meterBar(progress)} \`${progress}%\`` }
            ),
        ],
      };
    }

    if (def.name === 'personalidade') {
      const argLower = extraClean.toLowerCase();
      // Check if user wants to change AI personality mode
      const matchedPreset = Object.values(PERSONALITIES).find(
        (p) => p.id === argLower || argLower === `modo ${p.id}` || argLower === `servidor ${p.id}`
      );
      if (matchedPreset) {
        if (argLower.startsWith('servidor ')) {
          if (!isGuildAdmin(member)) {
            return {
              embeds: [errorEmbed('Permissão Negada', 'Apenas administradores podem alterar a personalidade padrão do servidor.')],
              ephemeral: true,
            };
          }
          await this.repos.guilds.update(guildId, { ai_personality: matchedPreset.id });
          return {
            embeds: [
              successEmbed(
                'Personalidade do Servidor Atualizada',
                `Agora o VØRTEX AI usará o modo **${matchedPreset.emoji} ${matchedPreset.name}** por padrão neste servidor!`
              ),
            ],
          };
        }
        await this.repos.users.update(guildId, author.id, { personality: matchedPreset.id });
        return {
          embeds: [
            successEmbed(
              'Sua Personalidade de IA Atualizada',
              `Quando eu conversar com você, vou usar o modo **${matchedPreset.emoji} ${matchedPreset.name}**!\n_${matchedPreset.description}_`
            ),
          ],
        };
      }

      if (argLower === 'listar' || argLower === 'lista') {
        const list = Object.values(PERSONALITIES)
          .map((p) => `${p.emoji} **${p.name}** (\`${p.id}\`) — ${p.description}`)
          .join('\n');
        return { embeds: [baseEmbed(BRAND.COLOR_PRIMARY).setTitle('🎭 Personalidades Disponíveis').setDescription(list)] };
      }

      // Fun personality reading for target or author
      const who = target || author;
      const idx = deterministicScore(who.id, 'vortex', 'personality') % PERSONALITY_READINGS.length;
      const reading = PERSONALITY_READINGS[idx];
      const userData = await this.repos.users.ensure(guildId, who.id);
      const activeMode = PERSONALITIES[userData.personality] || null;
      return {
        embeds: [
          funEmbed(
            `🎭 Leitura de Personalidade — ${who.displayName || who.username}`,
            `**Arquétipo:** ${reading.arch}\n${reading.desc}\n\n${
              activeMode
                ? `**Modo de IA preferido:** ${activeMode.emoji} ${activeMode.name}`
                : '💡 *Dica:* Use `/personalidade modo:<id>` ou `vpersonalidade <id>` para escolher minha personalidade com você!'
            }`
          ),
        ],
      };
    }

    return { embeds: [errorEmbed('Erro', 'Ação de diversão não implementada.')] };
  }
}

function warningMsg(title, desc) {
  return baseEmbed(BRAND.COLOR_WARNING).setTitle(`⚠️ ${title}`).setDescription(desc);
}
