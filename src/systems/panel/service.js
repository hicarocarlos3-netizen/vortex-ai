import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
} from 'discord.js';
import { BRAND, PERSONALITIES } from '../../config/constants.js';
import { baseEmbed, successEmbed } from '../../utils/embeds.js';
import { formatDuration } from '../../utils/text.js';

export async function buildPanelPayload({ guild, client, repos, aiEngine, section = 'overview' }) {
  const settings = await repos.guilds.ensure(guild.id);
  const stats = await repos.analytics.getGuildStats(guild.id);
  const ticketStats = await repos.tickets.countStats(guild.id);
  const providers = aiEngine ? await aiEngine.getConfiguredProviders() : [];
  const activeProviders = providers.filter((p) => p.ready).map((p) => `\`${p.provider}\``).join(', ') || 'nenhum';

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('panel:nav:overview').setLabel('Resumo').setEmoji('📊').setStyle(section === 'overview' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('panel:nav:ai').setLabel('IA & Memória').setEmoji('🤖').setStyle(section === 'ai' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('panel:nav:channels').setLabel('Canais').setEmoji('📺').setStyle(section === 'channels' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('panel:nav:security').setLabel('Segurança').setEmoji('🛡️').setStyle(section === 'security' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('panel:nav:roles').setLabel('Permissões').setEmoji('🔑').setStyle(section === 'roles' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  if (section === 'ai') {
    const pers = PERSONALITIES[settings.ai_personality] || PERSONALITIES.padrao;
    const embed = baseEmbed(BRAND.COLOR_PRIMARY)
      .setTitle('🤖 Painel VØRTEX AI — Inteligência Artificial & Memória')
      .addFields(
        { name: 'IA Ativa', value: settings.ai_enabled ? '✅ Ligada' : '⛔ Desligada', inline: true },
        { name: 'Modo de Resposta', value: `\`${settings.ai_mode}\``, inline: true },
        { name: 'Personalidade', value: `${pers.emoji} ${pers.name}`, inline: true },
        { name: 'Memória Contextual', value: settings.memory_enabled ? `✅ Ativa (${settings.memory_limit} msgs)` : '⛔ Desligada', inline: true },
        { name: 'Prefixo V (sem barra)', value: settings.v_prefix_enabled ? '✅ Ativo' : '⛔ Desligado', inline: true },
        { name: 'Interação com Bots', value: settings.bot_interop_enabled ? '✅ Ativa' : '⛔ Desligada', inline: true },
        { name: 'Provedores Prontos', value: activeProviders }
      );

    const toggleRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('panel:toggle:ai_enabled').setLabel(settings.ai_enabled ? 'Desligar IA' : 'Ligar IA').setStyle(settings.ai_enabled ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('panel:toggle:memory_enabled').setLabel(settings.memory_enabled ? 'Desligar Memória' : 'Ligar Memória').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel:toggle:v_prefix_enabled').setLabel(settings.v_prefix_enabled ? 'Desligar Prefixo V' : 'Ligar Prefixo V').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel:toggle:bot_interop_enabled').setLabel(settings.bot_interop_enabled ? 'Desligar Interop Bots' : 'Ligar Interop Bots').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel:action:clear_memory').setLabel('Limpar Memória').setEmoji('🧹').setStyle(ButtonStyle.Danger)
    );

    const persSelect = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('panel:select:personality')
        .setPlaceholder('Escolher personalidade padrão do servidor...')
        .addOptions(
          Object.values(PERSONALITIES).map((p) => ({
            label: p.name,
            value: p.id,
            emoji: p.emoji,
            description: p.description.slice(0, 90),
            default: p.id === settings.ai_personality,
          }))
        )
    );

    const modeSelect = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('panel:select:ai_mode')
        .setPlaceholder('Modo de participação nos canais...')
        .addOptions([
          { label: 'Menção / Chamado', value: 'mention', description: 'Responde quando mencionado ou chamado por "vortex"', default: settings.ai_mode === 'mention' },
          { label: 'Canais Ativos', value: 'active_channels', description: 'Responde livremente nos canais configurados de IA', default: settings.ai_mode === 'active_channels' },
          { label: 'Comunidade Espontânea', value: 'spontaneous', description: 'Menção + participação ocasional sem ficar repetitivo', default: settings.ai_mode === 'spontaneous' },
        ])
    );

    return { embeds: [embed], components: [navRow, toggleRow, persSelect, modeSelect] };
  }

  if (section === 'channels') {
    const aiChannels = settings.ai_channels.length ? settings.ai_channels.map((id) => `<#${id}>`).join(', ') : 'Todos os permitidos';
    const embed = baseEmbed(BRAND.COLOR_INFO)
      .setTitle('📺 Painel VØRTEX AI — Gerenciamento de Canais')
      .addFields(
        { name: 'Canais dedicados de IA', value: aiChannels },
        { name: 'Canal de Logs Gerais', value: settings.log_channel_id ? `<#${settings.log_channel_id}>` : 'Não definido', inline: true },
        { name: 'Logs de Moderação', value: settings.mod_log_channel_id ? `<#${settings.mod_log_channel_id}>` : 'Não definido', inline: true },
        { name: 'Logs de Tickets', value: settings.ticket_log_channel_id ? `<#${settings.ticket_log_channel_id}>` : 'Não definido', inline: true },
        { name: 'Boas-vindas', value: settings.welcome_channel_id ? `<#${settings.welcome_channel_id}>` : 'Não definido', inline: true }
      );

    const aiChSelect = new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder()
        .setCustomId('panel:channel:toggle_ai')
        .setPlaceholder('Adicionar/remover canal dedicado de IA...')
        .setChannelTypes(ChannelType.GuildText, ChannelType.PublicThread)
    );
    const modLogSelect = new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder()
        .setCustomId('panel:channel:mod_log')
        .setPlaceholder('Definir canal de logs de moderação...')
        .setChannelTypes(ChannelType.GuildText)
    );
    const ticketLogSelect = new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder()
        .setCustomId('panel:channel:ticket_log')
        .setPlaceholder('Definir canal de logs/transcrições de tickets...')
        .setChannelTypes(ChannelType.GuildText)
    );
    const welcomeSelect = new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder()
        .setCustomId('panel:channel:welcome')
        .setPlaceholder('Definir canal de boas-vindas...')
        .setChannelTypes(ChannelType.GuildText)
    );

    return { embeds: [embed], components: [navRow, aiChSelect, modLogSelect, ticketLogSelect, welcomeSelect] };
  }

  if (section === 'security') {
    const embed = baseEmbed(BRAND.COLOR_MOD)
      .setTitle('🛡️ Painel VØRTEX AI — Moderação & Segurança')
      .addFields(
        { name: 'AutoMod Global', value: settings.automod_enabled ? '✅ Ativo' : '⛔ Desligado', inline: true },
        { name: 'Anti-Spam / Flood', value: settings.automod_spam ? '✅' : '⛔', inline: true },
        { name: 'Anti-Golpe / Phishing', value: settings.automod_scam ? '✅' : '⛔', inline: true },
        { name: 'Filtro Inadequado', value: settings.automod_profanity ? '✅' : '⛔', inline: true },
        { name: 'Bloquear Convites', value: settings.automod_invites ? '✅' : '⛔', inline: true },
        { name: 'Anti-Mass Mention', value: settings.automod_mentions ? '✅' : '⛔', inline: true },
        { name: 'Ação Padrão', value: `\`${settings.automod_action}\``, inline: true },
        { name: 'IA em Tickets', value: settings.ticket_ai_enabled ? '✅ Ativa' : '⛔ Desligada', inline: true }
      );

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('panel:toggle:automod_enabled').setLabel('AutoMod').setStyle(settings.automod_enabled ? ButtonStyle.Success : ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('panel:toggle:automod_spam').setLabel('Spam/Flood').setStyle(settings.automod_spam ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel:toggle:automod_scam').setLabel('Anti-Golpe').setStyle(settings.automod_scam ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel:toggle:automod_profanity').setLabel('Filtro Palavras').setStyle(settings.automod_profanity ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel:toggle:automod_invites').setLabel('Convites').setStyle(settings.automod_invites ? ButtonStyle.Success : ButtonStyle.Secondary)
    );
    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('panel:toggle:automod_mentions').setLabel('Menções').setStyle(settings.automod_mentions ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel:toggle:automod_caps').setLabel('Caps Lock').setStyle(settings.automod_caps ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel:toggle:ticket_ai_enabled').setLabel('IA nos Tickets').setStyle(settings.ticket_ai_enabled ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('panel:toggle:xp_enabled').setLabel('Sistema XP').setStyle(settings.xp_enabled ? ButtonStyle.Success : ButtonStyle.Secondary)
    );

    return { embeds: [embed], components: [navRow, row1, row2] };
  }

  if (section === 'roles') {
    const staff = settings.staff_role_ids.length ? settings.staff_role_ids.map((id) => `<@&${id}>`).join(', ') : 'Nenhum cargo adicional definido';
    const ignored = settings.ignored_role_ids.length ? settings.ignored_role_ids.map((id) => `<@&${id}>`).join(', ') : 'Nenhum';

    const embed = baseEmbed(BRAND.COLOR_PRIMARY)
      .setTitle('🔑 Painel VØRTEX AI — Permissões & Cargos')
      .setDescription('Administradores do Discord já têm acesso total ao servidor. Aqui você gerencia cargos extras de equipe e cargos ignorados pelo AutoMod.')
      .addFields(
        { name: 'Cargos Staff (Tickets / Mod)', value: staff },
        { name: 'Cargos Ignorados pelo AutoMod', value: ignored }
      );

    const staffRow = new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder()
        .setCustomId('panel:role:toggle_staff')
        .setPlaceholder('Adicionar/remover cargo Staff...')
    );
    const ignoredRow = new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder()
        .setCustomId('panel:role:toggle_ignored')
        .setPlaceholder('Adicionar/remover cargo ignorado no AutoMod...')
    );

    return { embeds: [embed], components: [navRow, staffRow, ignoredRow] };
  }

  // Overview section
  const memMB = Math.round(process.memoryUsage().rss / 1024 / 1024);
  const embed = baseEmbed(BRAND.COLOR_PRIMARY)
    .setTitle(`📊 Painel VØRTEX AI — ${guild.name}`)
    .setDescription('Use os botões abaixo para gerenciar IA, memória, personalidades, canais, permissões e segurança.')
    .addFields(
      { name: '🤖 IA / Memória', value: `${settings.ai_enabled ? 'Ativa' : 'Off'} • ${settings.memory_enabled ? 'Memória On' : 'Memória Off'}`, inline: true },
      { name: '🎭 Personalidade', value: `${PERSONALITIES[settings.ai_personality]?.emoji || '🌀'} ${PERSONALITIES[settings.ai_personality]?.name || 'Padrão'}`, inline: true },
      { name: '🎫 Tickets', value: `${ticketStats.open} aberto(s) / ${ticketStats.total} total`, inline: true },
      { name: '💬 Interações de IA', value: `${stats.ai_completion || 0}`, inline: true },
      { name: '🛡️ AutoMod', value: settings.automod_enabled ? '✅ Protegendo' : '⛔ Desligado', inline: true },
      { name: '⏱️ Bot Health', value: `${formatDuration(process.uptime() * 1000)} • ${client.ws?.ping ?? '?'}ms • ${memMB}MB`, inline: true },
      { name: '🔌 Provedores de IA Prontos', value: activeProviders }
    );

  return { embeds: [embed], components: [navRow] };
}

export async function handlePanelInteraction(interaction, { client, repos, aiEngine }) {
  const id = interaction.customId;

  if (id.startsWith('panel:nav:')) {
    const section = id.split(':')[2];
    const payload = await buildPanelPayload({ guild: interaction.guild, client, repos, aiEngine, section });
    return interaction.update(payload);
  }

  if (id.startsWith('panel:toggle:')) {
    const field = id.split(':')[2];
    const current = await repos.guilds.ensure(interaction.guild.id);
    await repos.guilds.update(interaction.guild.id, { [field]: !current[field] });
    const section = field.startsWith('automod') || field === 'ticket_ai_enabled' || field === 'xp_enabled' ? 'security' : 'ai';
    const payload = await buildPanelPayload({ guild: interaction.guild, client, repos, aiEngine, section });
    return interaction.update(payload);
  }

  if (id === 'panel:action:clear_memory') {
    const deleted = await repos.memory.clearGuild(interaction.guild.id);
    return interaction.reply({
      embeds: [successEmbed('Memória Limpa', `Foram removidas **${deleted}** mensagens do contexto deste servidor.`)],
      ephemeral: true,
    });
  }

  if (id === 'panel:select:personality') {
    await repos.guilds.update(interaction.guild.id, { ai_personality: interaction.values[0] });
    const payload = await buildPanelPayload({ guild: interaction.guild, client, repos, aiEngine, section: 'ai' });
    return interaction.update(payload);
  }

  if (id === 'panel:select:ai_mode') {
    await repos.guilds.update(interaction.guild.id, { ai_mode: interaction.values[0] });
    const payload = await buildPanelPayload({ guild: interaction.guild, client, repos, aiEngine, section: 'ai' });
    return interaction.update(payload);
  }

  if (id.startsWith('panel:channel:')) {
    const kind = id.split(':')[2];
    const chId = interaction.values[0];
    if (kind === 'toggle_ai') await repos.guilds.toggleInList(interaction.guild.id, 'ai_channels', chId);
    if (kind === 'mod_log') await repos.guilds.update(interaction.guild.id, { mod_log_channel_id: chId });
    if (kind === 'ticket_log') await repos.guilds.update(interaction.guild.id, { ticket_log_channel_id: chId });
    if (kind === 'welcome') await repos.guilds.update(interaction.guild.id, { welcome_channel_id: chId });
    const payload = await buildPanelPayload({ guild: interaction.guild, client, repos, aiEngine, section: 'channels' });
    return interaction.update(payload);
  }

  if (id.startsWith('panel:role:')) {
    const kind = id.split(':')[2];
    const roleId = interaction.values[0];
    if (kind === 'toggle_staff') await repos.guilds.toggleInList(interaction.guild.id, 'staff_role_ids', roleId);
    if (kind === 'toggle_ignored') await repos.guilds.toggleInList(interaction.guild.id, 'ignored_role_ids', roleId);
    const payload = await buildPanelPayload({ guild: interaction.guild, client, repos, aiEngine, section: 'roles' });
    return interaction.update(payload);
  }
}
