import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { processAttachments } from '../../ai/attachments.js';
import { BRAND, PERSONALITIES } from '../../config/constants.js';
import { detectOtherBotCommandRequest, BOT_COMMAND_LIMITATION_NOTICE } from '../../integrations/botInterop.js';
import { formatSearchContext, searchWeb } from '../../integrations/search.js';
import { getWeather, lookupGithubRepo } from '../../integrations/tools.js';
import { baseEmbed, errorEmbed, infoEmbed, successEmbed } from '../../utils/embeds.js';
import { isGuildAdmin } from '../../utils/permissions.js';
import { splitMessage, truncate } from '../../utils/text.js';

export function buildAiCommands() {
  const iaCmd = {
    category: 'ai',
    data: new SlashCommandBuilder()
      .setName('ia')
      .setDescription('Converse diretamente com o VØRTEX AI (com suporte a imagem/arquivo e pesquisa).')
      .addStringOption((o) =>
        o.setName('pergunta').setDescription('O que você quer perguntar ou pedir?').setRequired(true).setMaxLength(1500)
      )
      .addAttachmentOption((o) =>
        o.setName('anexo').setDescription('Imagem ou arquivo de texto/código para analisar').setRequired(false)
      )
      .addBooleanOption((o) =>
        o.setName('pesquisar').setDescription('Buscar informações atualizadas na web antes de responder').setRequired(false)
      )
      .addStringOption((o) =>
        o
          .setName('personalidade')
          .setDescription('Usar uma personalidade específica nesta resposta')
          .setRequired(false)
          .addChoices(...Object.values(PERSONALITIES).map((p) => ({ name: `${p.emoji} ${p.name}`, value: p.id })))
      ),
    async execute(interaction, ctx) {
      await interaction.deferReply();
      const prompt = interaction.options.getString('pergunta', true);

      if (detectOtherBotCommandRequest(prompt)) {
        return interaction.editReply({ content: BOT_COMMAND_LIMITATION_NOTICE });
      }

      const attachment = interaction.options.getAttachment('anexo');
      const doSearch = interaction.options.getBoolean('pesquisar') || false;
      const personalityOverride = interaction.options.getString('personalidade');

      const settings = interaction.guildId
        ? await ctx.repos.guilds.ensure(interaction.guildId)
        : { ai_personality: 'padrao', ai_custom_prompt: '', memory_enabled: true, memory_limit: 18 };
      const userData = interaction.guildId
        ? await ctx.repos.users.ensure(interaction.guildId, interaction.user.id)
        : null;

      const { images, textBlocks, warnings } = attachment
        ? await processAttachments([attachment])
        : { images: [], textBlocks: [], warnings: [] };

      let searchContext = '';
      if (doSearch) {
        const searchRes = await searchWeb(prompt, { repos: ctx.repos });
        searchContext = formatSearchContext(searchRes);
      }

      const res = await ctx.aiEngine.chat({
        guildId: interaction.guildId || 'dm',
        channelId: interaction.channelId,
        userId: interaction.user.id,
        authorName: interaction.user.displayName || interaction.user.username,
        guildName: interaction.guild?.name || 'DM',
        channelName: interaction.channel?.name || 'dm',
        prompt,
        images,
        textBlocks,
        personalityId: personalityOverride || userData?.personality || settings.ai_personality,
        customPrompt: settings.ai_custom_prompt,
        useMemory: settings.memory_enabled,
        memoryLimit: settings.memory_limit,
        searchContext,
      });

      const full = warnings.length ? `${res.text}\n\n_Notas: ${warnings.join(' | ')}_` : res.text;
      const chunks = splitMessage(full);
      await interaction.editReply({ content: chunks[0], allowedMentions: { parse: ['users'] } });
      for (const extra of chunks.slice(1)) {
        await interaction.followUp({ content: extra, allowedMentions: { parse: ['users'] } });
      }
    },
  };

  const memoriaCmd = {
    category: 'ai',
    data: new SlashCommandBuilder()
      .setName('memoria')
      .setDescription('Gerencia a memória contextual de conversa do VØRTEX AI.')
      .setDMPermission(false)
      .addSubcommand((s) => s.setName('status').setDescription('Mostra quantas mensagens estão na memória deste canal.'))
      .addSubcommand((s) => s.setName('limpar-canal').setDescription('Limpa a memória contextual deste canal.'))
      .addSubcommand((s) => s.setName('limpar-servidor').setDescription('Limpa toda a memória deste servidor (Admin).')),
    async execute(interaction, ctx) {
      const sub = interaction.options.getSubcommand();
      if (sub === 'status') {
        const settings = await ctx.repos.guilds.ensure(interaction.guildId);
        const count = await ctx.repos.memory.countChannel(interaction.channelId);
        const summary = await ctx.repos.memory.getSummary(interaction.channelId);
        return interaction.reply({
          embeds: [
            infoEmbed(
              'Memória Contextual',
              `**Status:** ${settings.memory_enabled ? '✅ Ativa' : '⛔ Desativada'}\n**Mensagens salvas neste canal:** ${count}\n**Janela de contexto:** ${settings.memory_limit}\n**Resumo de longo prazo:** ${summary ? truncate(summary, 500) : 'Nenhum gerado ainda.'}`
            ),
          ],
          ephemeral: true,
        });
      }
      if (!isGuildAdmin(interaction.member) && !interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
        return interaction.reply({
          embeds: [errorEmbed('Sem Permissão', 'Você precisa da permissão **Gerenciar Mensagens** ou **Admin** para limpar a memória.')],
          ephemeral: true,
        });
      }
      if (sub === 'limpar-canal') {
        const removed = await ctx.repos.memory.clearChannel(interaction.channelId);
        return interaction.reply({
          embeds: [successEmbed('Memória do Canal Limpa', `Foram removidas **${removed}** mensagens de contexto deste canal.`)],
          ephemeral: true,
        });
      }
      if (!isGuildAdmin(interaction.member)) {
        return interaction.reply({
          embeds: [errorEmbed('Apenas Admin', 'Apenas administradores podem limpar a memória de todo o servidor.')],
          ephemeral: true,
        });
      }
      const removed = await ctx.repos.memory.clearGuild(interaction.guildId);
      return interaction.reply({
        embeds: [successEmbed('Memória do Servidor Limpa', `Foram removidas **${removed}** mensagens de contexto do servidor.`)],
        ephemeral: true,
      });
    },
  };

  const resumirCmd = {
    category: 'ai',
    data: new SlashCommandBuilder()
      .setName('resumir')
      .setDescription('Resume um texto enviado ou as mensagens recentes deste canal.')
      .addStringOption((o) => o.setName('texto').setDescription('Texto para resumir (vazio = resume mensagens recentes)').setRequired(false).setMaxLength(3500))
      .addIntegerOption((o) => o.setName('mensagens').setDescription('Quantas mensagens recentes resumir (5 a 40)').setMinValue(5).setMaxValue(40)),
    async execute(interaction, ctx) {
      await interaction.deferReply();
      const text = interaction.options.getString('texto');
      let source = text;

      if (!source && interaction.channel?.messages?.fetch) {
        const limit = interaction.options.getInteger('mensagens') || 20;
        const fetched = await interaction.channel.messages.fetch({ limit });
        source = [...fetched.values()]
          .reverse()
          .filter((m) => m.content?.trim())
          .map((m) => `[${m.author.username}]: ${m.content}`)
          .join('\n');
      }

      if (!source || !source.trim()) {
        return interaction.editReply({ embeds: [errorEmbed('Nada para Resumir', 'Envie um texto ou use em um canal com mensagens recentes.')] });
      }

      const res = await ctx.aiEngine.rawComplete({
        messages: [
          {
            role: 'user',
            content: `Resuma de forma clara, em tópicos objetivos, no mesmo idioma do conteúdo abaixo. Não invente informações:\n\n${source.slice(0, 12000)}`,
          },
        ],
        temperature: 0.3,
        maxTokens: 700,
      });

      return interaction.editReply({
        embeds: [baseEmbed(BRAND.COLOR_INFO).setTitle('📝 Resumo VØRTEX AI').setDescription(truncate(res.text, 4000))],
      });
    },
  };

  const traduzirCmd = {
    category: 'ai',
    data: new SlashCommandBuilder()
      .setName('traduzir')
      .setDescription('Traduz um texto mantendo contexto natural com IA.')
      .addStringOption((o) => o.setName('idioma').setDescription('Idioma de destino (ex: Inglês, Português, Espanhol, Japonês)').setRequired(true))
      .addStringOption((o) => o.setName('texto').setDescription('Texto a ser traduzido').setRequired(true).setMaxLength(2000)),
    async execute(interaction, ctx) {
      await interaction.deferReply();
      const idioma = interaction.options.getString('idioma', true);
      const texto = interaction.options.getString('texto', true);
      const res = await ctx.aiEngine.rawComplete({
        messages: [
          {
            role: 'user',
            content: `Traduza naturalmente o texto abaixo para **${idioma}**. Retorne apenas a tradução (sem explicações extras):\n\n${texto}`,
          },
        ],
        temperature: 0.2,
        maxTokens: 1000,
      });
      return interaction.editReply({
        embeds: [
          baseEmbed(BRAND.COLOR_INFO)
            .setTitle(`🌐 Tradução → ${idioma}`)
            .addFields(
              { name: 'Original', value: truncate(texto, 1000) },
              { name: 'Tradução', value: truncate(res.text, 1000) }
            ),
        ],
      });
    },
  };

  const pesquisarCmd = {
    category: 'ai',
    data: new SlashCommandBuilder()
      .setName('pesquisar')
      .setDescription('Pesquisa informações reais na web usando APIs integradas (Tavily/Brave/Serper/Wikipedia).')
      .addStringOption((o) => o.setName('consulta').setDescription('O que você deseja pesquisar?').setRequired(true).setMaxLength(300)),
    async execute(interaction, ctx) {
      await interaction.deferReply();
      const query = interaction.options.getString('consulta', true);
      const result = await searchWeb(query, { repos: ctx.repos, maxResults: 5 });

      if (!result.results.length) {
        return interaction.editReply({
          embeds: [errorEmbed('Sem Resultados', `Não encontrei resultados confiáveis para **${query}**.`)],
        });
      }

      const desc = result.results
        .map((r, i) => `**${i + 1}. [${r.title}](${r.url})**\n${truncate(r.snippet, 220)}`)
        .join('\n\n');

      return interaction.editReply({
        embeds: [
          baseEmbed(BRAND.COLOR_INFO)
            .setTitle(`🔎 Pesquisa: ${truncate(query, 80)}`)
            .setDescription(truncate(desc, 4000))
            .setFooter({ text: `VØRTEX AI • Fonte: ${result.provider}` }),
        ],
      });
    },
  };

  const codigoCmd = {
    category: 'ai',
    data: new SlashCommandBuilder()
      .setName('codigo')
      .setDescription('Gera, explica ou revisa código com o VØRTEX AI no modo técnico.')
      .addStringOption((o) => o.setName('pedido').setDescription('Descreva o código, bug ou dúvida técnica').setRequired(true).setMaxLength(1800))
      .addStringOption((o) => o.setName('linguagem').setDescription('Linguagem (ex: JavaScript, Python, SQL, Rust)').setRequired(false)),
    async execute(interaction, ctx) {
      await interaction.deferReply();
      const pedido = interaction.options.getString('pedido', true);
      const linguagem = interaction.options.getString('linguagem') || '';
      const res = await ctx.aiEngine.chat({
        guildId: interaction.guildId || 'dm',
        channelId: interaction.channelId,
        userId: interaction.user.id,
        authorName: interaction.user.username,
        prompt: `${linguagem ? `[Linguagem: ${linguagem}] ` : ''}${pedido}`,
        personalityId: 'tecnico',
        useMemory: false,
      });
      const chunks = splitMessage(res.text);
      await interaction.editReply({ content: chunks[0] });
      for (const extra of chunks.slice(1)) {
        await interaction.followUp({ content: extra });
      }
    },
  };

  const climaCmd = {
    category: 'ai',
    data: new SlashCommandBuilder()
      .setName('clima')
      .setDescription('Consulta o clima atual em tempo real (Open-Meteo).')
      .addStringOption((o) => o.setName('cidade').setDescription('Nome da cidade (ex: São Paulo, Lisboa)').setRequired(true)),
    async execute(interaction) {
      await interaction.deferReply();
      const cidade = interaction.options.getString('cidade', true);
      const data = await getWeather(cidade);
      if (!data) {
        return interaction.editReply({ embeds: [errorEmbed('Cidade não encontrada', `Não encontrei dados para **${cidade}**.`)] });
      }
      return interaction.editReply({
        embeds: [
          baseEmbed(BRAND.COLOR_INFO)
            .setTitle(`🌦️ Clima em ${data.location}`)
            .addFields(
              { name: 'Condição', value: data.condition, inline: true },
              { name: 'Temperatura', value: `${data.temperatureC}°C`, inline: true },
              { name: 'Sensação', value: `${data.feelsLikeC}°C`, inline: true },
              { name: 'Umidade', value: `${data.humidity}%`, inline: true },
              { name: 'Vento', value: `${data.windKmh} km/h`, inline: true }
            )
            .setFooter({ text: 'VØRTEX AI • Dados Open-Meteo' }),
        ],
      });
    },
  };

  const githubCmd = {
    category: 'ai',
    data: new SlashCommandBuilder()
      .setName('github')
      .setDescription('Consulta informações reais de um repositório no GitHub.')
      .addStringOption((o) => o.setName('repo').setDescription('Formato: usuario/repositorio (ex: discordjs/discord.js)').setRequired(true)),
    async execute(interaction, ctx) {
      await interaction.deferReply();
      const repoSlug = interaction.options.getString('repo', true);
      const repo = await lookupGithubRepo(repoSlug, { repos: ctx.repos });
      if (!repo) {
        return interaction.editReply({ embeds: [errorEmbed('Não encontrado', `Repositório \`${repoSlug}\` não encontrado no GitHub.`)] });
      }
      return interaction.editReply({
        embeds: [
          baseEmbed(BRAND.COLOR_OWNER)
            .setTitle(`🐙 ${repo.fullName}`)
            .setURL(repo.url)
            .setDescription(truncate(repo.description, 500))
            .addFields(
              { name: '⭐ Estrelas', value: `${repo.stars}`, inline: true },
              { name: '🍴 Forks', value: `${repo.forks}`, inline: true },
              { name: '🐛 Issues', value: `${repo.openIssues}`, inline: true },
              { name: 'Linguagem', value: repo.language, inline: true },
              { name: 'Licença', value: repo.license, inline: true }
            ),
        ],
      });
    },
  };

  return [iaCmd, memoriaCmd, resumirCmd, traduzirCmd, pesquisarCmd, codigoCmd, climaCmd, githubCmd];
}
