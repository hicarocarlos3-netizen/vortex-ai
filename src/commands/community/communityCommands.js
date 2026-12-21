import { SlashCommandBuilder } from 'discord.js';
import { ACHIEVEMENTS, BRAND, PERSONALITIES, SHOP_ITEMS } from '../../config/constants.js';
import { buildPollPayload } from '../../systems/community/polls.js';
import { xpRequiredForLevel } from '../../systems/community/xp.js';
import { baseEmbed, errorEmbed, successEmbed } from '../../utils/embeds.js';
import { formatDuration } from '../../utils/text.js';

export function buildCommunityCommands() {
  const perfil = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('perfil')
      .setDescription('Mostra o perfil completo de um membro da comunidade.')
      .setDMPermission(false)
      .addUserOption((o) => o.setName('usuario').setDescription('Membro (opcional)'))
      .addStringOption((o) => o.setName('bio').setDescription('Atualizar sua própria bio').setMaxLength(160)),
    async execute(interaction, ctx) {
      const bio = interaction.options.getString('bio');
      if (bio) {
        await ctx.repos.users.update(interaction.guildId, interaction.user.id, { bio });
        return interaction.reply({ embeds: [successEmbed('Bio Atualizada', `Sua nova bio: *${bio}*`)], ephemeral: true });
      }
      const who = interaction.options.getUser('usuario') || interaction.user;
      const u = await ctx.repos.users.ensure(interaction.guildId, who.id);
      const pos = await ctx.repos.users.getRank(interaction.guildId, who.id);
      const nextXp = xpRequiredForLevel(u.level + 1);
      const badges = u.achievements
        .map((id) => ACHIEVEMENTS.find((a) => a.id === id))
        .filter(Boolean)
        .map((a) => `${a.emoji} ${a.name}`)
        .join(', ');
      const items = u.inventory
        .map((id) => SHOP_ITEMS.find((i) => i.id === id))
        .filter(Boolean)
        .map((i) => `${i.emoji} ${i.name}`)
        .join(', ');
      const pers = PERSONALITIES[u.personality] || null;

      return interaction.reply({
        embeds: [
          baseEmbed(BRAND.COLOR_PRIMARY)
            .setTitle(`👤 Perfil de ${who.displayName || who.username}${u.title ? ` — ${u.title}` : ''}`)
            .setThumbnail(who.displayAvatarURL?.() || null)
            .setDescription(u.bio || '*Sem bio definida. Use `/perfil bio:...` para personalizar!*')
            .addFields(
              { name: '🏆 Rank', value: `#${pos}`, inline: true },
              { name: '⚡ Nível', value: `${u.level}`, inline: true },
              { name: '✨ XP', value: `${u.xp} / ${nextXp}`, inline: true },
              { name: '🪙 Moedas', value: `${u.coins}`, inline: true },
              { name: '⭐ Reputação', value: `${u.reputation}`, inline: true },
              { name: '💬 Mensagens', value: `${u.messages_count}`, inline: true },
              { name: '🧠 Quizzes', value: `${u.quiz_wins} vitórias`, inline: true },
              { name: '🎭 IA Favorita', value: pers ? `${pers.emoji} ${pers.name}` : 'Padrão do servidor', inline: true },
              { name: '🏅 Conquistas', value: badges || 'Nenhuma ainda' },
              { name: '🎒 Inventário', value: items || 'Vazio' }
            ),
        ],
      });
    },
  };

  const ranking = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('ranking')
      .setDescription('Exibe o ranking top 10 do servidor.')
      .setDMPermission(false)
      .addStringOption((o) =>
        o
          .setName('categoria')
          .setDescription('Ordenar por...')
          .addChoices(
            { name: 'XP / Nível', value: 'xp' },
            { name: 'Moedas Virtuais', value: 'coins' },
            { name: 'Reputação', value: 'reputation' },
            { name: 'Mensagens', value: 'messages' }
          )
      ),
    async execute(interaction, ctx) {
      const by = interaction.options.getString('categoria') || 'xp';
      const rows = await ctx.repos.users.getLeaderboard(interaction.guildId, by, 10);
      if (!rows.length) {
        return interaction.reply({ embeds: [errorEmbed('Ranking Vazio', 'Ainda não há atividade registrada neste servidor.')] });
      }
      const medals = ['🥇', '🥈', '🥉'];
      const labels = { xp: 'XP', coins: '🪙', reputation: '⭐', messages: '💬' };
      const lines = rows.map((u, idx) => {
        const prefix = medals[idx] || `**${idx + 1}.**`;
        const val =
          by === 'coins' ? `${u.coins}` : by === 'reputation' ? `${u.reputation}` : by === 'messages' ? `${u.messages_count}` : `${u.xp} (Nível ${u.level})`;
        return `${prefix} <@${u.user_id}> — ${labels[by]} **${val}**`;
      });

      return interaction.reply({
        embeds: [baseEmbed(BRAND.COLOR_PRIMARY).setTitle(`🏆 Ranking do Servidor (${by.toUpperCase()})`).setDescription(lines.join('\n'))],
        allowedMentions: { parse: [] },
      });
    },
  };

  const rep = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('rep')
      .setDescription('Dá +1 ponto de reputação para um membro (cooldown 24h).')
      .setDMPermission(false)
      .addUserOption((o) => o.setName('usuario').setDescription('Membro que merece reputação').setRequired(true)),
    async execute(interaction, ctx) {
      const target = interaction.options.getUser('usuario', true);
      const res = await ctx.economyService.giveReputation(interaction.guildId, interaction.user.id, target.id);
      if (!res.ok) {
        const msg = res.remainingMs
          ? `Você já deu reputação hoje. Tente novamente em **${formatDuration(res.remainingMs)}**.`
          : res.error;
        return interaction.reply({ embeds: [errorEmbed('Não foi possível', msg)], ephemeral: true });
      }
      return interaction.reply({
        embeds: [
          successEmbed(
            'Reputação Concedida!',
            `<@${interaction.user.id}> deu **+1 ⭐** para <@${target.id}>!\nReputação total: **${res.receiver.reputation}**`
          ),
        ],
      });
    },
  };

  const saldo = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('saldo')
      .setDescription('Consulta o saldo de moedas virtuais.')
      .setDMPermission(false)
      .addUserOption((o) => o.setName('usuario').setDescription('Membro (opcional)')),
    async execute(interaction, ctx) {
      const who = interaction.options.getUser('usuario') || interaction.user;
      const u = await ctx.repos.users.ensure(interaction.guildId, who.id);
      return interaction.reply({
        embeds: [baseEmbed(BRAND.COLOR_SUCCESS).setTitle(`🪙 Carteira de ${who.displayName || who.username}`).setDescription(`Saldo atual: **${u.coins}** moedas virtuais`)],
      });
    },
  };

  const diario = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('diario')
      .setDescription('Resgata sua recompensa diária de moedas virtuais!')
      .setDMPermission(false),
    async execute(interaction, ctx) {
      const res = await ctx.economyService.claimDaily(interaction.guildId, interaction.user.id);
      if (!res.ok) {
        return interaction.reply({
          embeds: [errorEmbed('Cooldown Diário', `Você já resgatou hoje! Volte em **${formatDuration(res.remainingMs)}**.`)],
          ephemeral: true,
        });
      }
      return interaction.reply({
        embeds: [
          successEmbed(
            'Recompensa Diária Resgatada!',
            `Você recebeu **+${res.reward} 🪙**!\nSaldo atual: **${res.user.coins}** moedas.`
          ),
        ],
      });
    },
  };

  const pagar = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('pagar')
      .setDescription('Transfere moedas virtuais para outro membro.')
      .setDMPermission(false)
      .addUserOption((o) => o.setName('usuario').setDescription('Destinatário').setRequired(true))
      .addIntegerOption((o) => o.setName('quantia').setDescription('Quantidade de moedas').setRequired(true).setMinValue(1)),
    async execute(interaction, ctx) {
      const target = interaction.options.getUser('usuario', true);
      const quantia = interaction.options.getInteger('quantia', true);
      const res = await ctx.economyService.transfer(interaction.guildId, interaction.user.id, target.id, quantia);
      if (!res.ok) {
        return interaction.reply({ embeds: [errorEmbed('Transferência Recusada', res.error)], ephemeral: true });
      }
      return interaction.reply({
        embeds: [
          successEmbed(
            'Transferência Concluída!',
            `<@${interaction.user.id}> enviou **${res.amount} 🪙** para <@${target.id}>.\nSeu novo saldo: **${res.senderBalance}** moedas.`
          ),
        ],
      });
    },
  };

  const loja = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('loja')
      .setDescription('Exibe os itens da loja de moedas virtuais do servidor.')
      .setDMPermission(false),
    async execute(interaction) {
      const list = SHOP_ITEMS.map(
        (i) => `${i.emoji} **${i.name}** (\`${i.id}\`) — **${i.price} 🪙**\n${i.description}`
      ).join('\n\n');
      return interaction.reply({
        embeds: [
          baseEmbed(BRAND.COLOR_PRIMARY)
            .setTitle('🛒 Loja VØRTEX AI')
            .setDescription(`${list}\n\nUse \`/comprar item:<id>\` para adquirir!`),
        ],
      });
    },
  };

  const comprar = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('comprar')
      .setDescription('Compra um item da loja com suas moedas virtuais.')
      .setDMPermission(false)
      .addStringOption((o) =>
        o
          .setName('item')
          .setDescription('Item desejado')
          .setRequired(true)
          .addChoices(...SHOP_ITEMS.map((i) => ({ name: `${i.emoji} ${i.name} (${i.price} moedas)`, value: i.id })))
      ),
    async execute(interaction, ctx) {
      const itemId = interaction.options.getString('item', true);
      const res = await ctx.economyService.buyItem(interaction.guildId, interaction.user.id, itemId);
      if (!res.ok) {
        return interaction.reply({ embeds: [errorEmbed('Compra Não Realizada', res.error)], ephemeral: true });
      }
      return interaction.reply({
        embeds: [
          successEmbed(
            'Compra Realizada!',
            `Você adquiriu **${res.item.emoji} ${res.item.name}**!\nSaldo restante: **${res.remainingCoins} 🪙**`
          ),
        ],
      });
    },
  };

  const enquete = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('enquete')
      .setDescription('Cria uma enquete interativa com votos em tempo real persistidos no banco.')
      .setDMPermission(false)
      .addStringOption((o) => o.setName('pergunta').setDescription('Pergunta da enquete').setRequired(true).setMaxLength(240))
      .addStringOption((o) => o.setName('opcoes').setDescription('Opções separadas por | (ex: Sim | Não | Talvez)').setRequired(true)),
    async execute(interaction, ctx) {
      const question = interaction.options.getString('pergunta', true);
      const rawOptions = interaction.options.getString('opcoes', true);
      const options = rawOptions
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      if (options.length < 2) {
        return interaction.reply({
          embeds: [errorEmbed('Opções Insuficientes', 'Informe pelo menos **2 opções** separadas por `|` (ex: `Pizza | Hambúrguer`).')],
          ephemeral: true,
        });
      }

      const poll = await ctx.repos.community.createPoll({
        guildId: interaction.guildId,
        channelId: interaction.channelId,
        creatorId: interaction.user.id,
        question,
        options,
      });
      const results = await ctx.repos.community.getPollResults(poll.id);
      const msg = await interaction.reply({ ...buildPollPayload(results), fetchReply: true });
      await ctx.repos.community.attachPollMessage(poll.id, msg.id);
    },
  };

  const jogo = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('jogo')
      .setDescription('Mini-jogos interativos da comunidade.')
      .setDMPermission(false)
      .addSubcommand((s) => s.setName('ppt').setDescription('Jogue Pedra, Papel ou Tesoura com botões!'))
      .addSubcommand((s) => s.setName('adivinhar').setDescription('Inicie um jogo de adivinhar o número secreto (1 a 100).'))
      .addSubcommand((s) =>
        s
          .setName('chute')
          .setDescription('Dê um palpite no jogo de adivinhação ativo neste canal.')
          .addIntegerOption((o) => o.setName('numero').setDescription('Seu palpite (1-100)').setRequired(true).setMinValue(1).setMaxValue(100))
      ),
    async execute(interaction, ctx) {
      const sub = interaction.options.getSubcommand();
      if (sub === 'ppt') {
        return interaction.reply(ctx.gameManager.buildRpsPrompt());
      }
      if (sub === 'adivinhar') {
        const state = ctx.gameManager.startGuessGame(interaction.channelId, 100);
        return interaction.reply({
          embeds: [
            baseEmbed(BRAND.COLOR_FUN)
              .setTitle('🎲 Adivinhe o Número!')
              .setDescription(`Escolhi um número entre **1 e ${state.max}**. Você tem **${state.maxTries} tentativas**!\nUse \`/jogo chute numero:<x>\` para tentar!`),
          ],
        });
      }
      const num = interaction.options.getInteger('numero', true);
      const res = ctx.gameManager.guess(interaction.channelId, num);
      if (!res) {
        return interaction.reply({
          embeds: [errorEmbed('Nenhum Jogo Ativo', 'Inicie uma partida com `/jogo adivinhar` primeiro!')],
          ephemeral: true,
        });
      }
      if (res.status === 'win') {
        const u = await ctx.repos.users.ensure(interaction.guildId, interaction.user.id);
        await ctx.repos.users.update(interaction.guildId, interaction.user.id, { coins: u.coins + 45 });
        return interaction.reply({
          embeds: [successEmbed('Acertou!', `<@${interaction.user.id}> descobriu o número **${res.secret}** em ${res.tries} tentativa(s) e ganhou **+45 🪙**!`)],
        });
      }
      if (res.status === 'lose') {
        return interaction.reply({
          embeds: [errorEmbed('Fim de Jogo!', `As tentativas acabaram! O número secreto era **${res.secret}**.`)],
        });
      }
      return interaction.reply({
        embeds: [baseEmbed(BRAND.COLOR_INFO).setTitle(`Palpite: ${num}`).setDescription(`O número secreto é **${res.hint}**!\nTentativas restantes: **${res.remaining}**`)],
      });
    },
  };

  const conquistas = {
    category: 'community',
    data: new SlashCommandBuilder()
      .setName('conquistas')
      .setDescription('Mostra todas as conquistas disponíveis e seu progresso.')
      .setDMPermission(false),
    async execute(interaction, ctx) {
      const u = await ctx.repos.users.ensure(interaction.guildId, interaction.user.id);
      const owned = new Set(u.achievements || []);
      const lines = ACHIEVEMENTS.map(
        (a) => `${owned.has(a.id) ? '✅' : '🔒'} ${a.emoji} **${a.name}** — ${a.description}`
      ).join('\n');
      return interaction.reply({
        embeds: [
          baseEmbed(BRAND.COLOR_PRIMARY)
            .setTitle(`🏅 Conquistas (${owned.size}/${ACHIEVEMENTS.length})`)
            .setDescription(lines),
        ],
      });
    },
  };

  return [perfil, ranking, rep, saldo, diario, pagar, loja, comprar, enquete, jogo, conquistas];
}
