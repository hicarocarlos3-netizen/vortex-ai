import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { BRAND } from '../../config/constants.js';
import { baseEmbed, errorEmbed, successEmbed } from '../../utils/embeds.js';
import { canModerateTarget, isGuildStaff } from '../../utils/permissions.js';
import { formatDuration, parseDurationMs, truncate } from '../../utils/text.js';

export function buildModCommands() {
  return [
    {
      category: 'moderation',
      data: new SlashCommandBuilder()
        .setName('mod')
        .setDescription('Sistema de moderação, avisos, punições e AutoMod do VØRTEX AI.')
        .setDMPermission(false)
        .addSubcommand((s) =>
          s
            .setName('aviso')
            .setDescription('Aplica um aviso registrado a um membro.')
            .addUserOption((o) => o.setName('usuario').setDescription('Membro').setRequired(true))
            .addStringOption((o) => o.setName('motivo').setDescription('Motivo do aviso').setRequired(true))
        )
        .addSubcommand((s) =>
          s
            .setName('avisos')
            .setDescription('Consulta os avisos ativos de um membro.')
            .addUserOption((o) => o.setName('usuario').setDescription('Membro').setRequired(true))
        )
        .addSubcommand((s) =>
          s
            .setName('limpar-avisos')
            .setDescription('Limpa todos os avisos ativos de um membro.')
            .addUserOption((o) => o.setName('usuario').setDescription('Membro').setRequired(true))
        )
        .addSubcommand((s) =>
          s
            .setName('timeout')
            .setDescription('Silencia temporariamente um membro.')
            .addUserOption((o) => o.setName('usuario').setDescription('Membro').setRequired(true))
            .addStringOption((o) => o.setName('duracao').setDescription('Ex: 10m, 1h, 2d').setRequired(true))
            .addStringOption((o) => o.setName('motivo').setDescription('Motivo'))
        )
        .addSubcommand((s) =>
          s
            .setName('kick')
            .setDescription('Expulsa um membro do servidor.')
            .addUserOption((o) => o.setName('usuario').setDescription('Membro').setRequired(true))
            .addStringOption((o) => o.setName('motivo').setDescription('Motivo'))
        )
        .addSubcommand((s) =>
          s
            .setName('ban')
            .setDescription('Bane um membro do servidor.')
            .addUserOption((o) => o.setName('usuario').setDescription('Membro').setRequired(true))
            .addStringOption((o) => o.setName('motivo').setDescription('Motivo'))
        )
        .addSubcommand((s) =>
          s
            .setName('unban')
            .setDescription('Remove o banimento de um usuário pelo ID.')
            .addStringOption((o) => o.setName('user_id').setDescription('ID do usuário').setRequired(true))
            .addStringOption((o) => o.setName('motivo').setDescription('Motivo'))
        )
        .addSubcommand((s) =>
          s
            .setName('limpar')
            .setDescription('Apaga mensagens recentes deste canal (1 a 100).')
            .addIntegerOption((o) => o.setName('quantidade').setDescription('Quantidade').setRequired(true).setMinValue(1).setMaxValue(100))
        )
        .addSubcommand((s) => s.setName('casos').setDescription('Lista os últimos casos registrados de moderação.'))
        .addSubcommand((s) =>
          s
            .setName('palavra-proibida')
            .setDescription('Adiciona ou remove uma palavra/frase do filtro do AutoMod.')
            .addStringOption((o) => o.setName('acao').setDescription('add ou remove').setRequired(true).addChoices({ name: 'Adicionar', value: 'add' }, { name: 'Remover', value: 'remove' }))
            .addStringOption((o) => o.setName('termo').setDescription('Palavra ou frase').setRequired(true))
        ),
      async execute(interaction, ctx) {
        const sub = interaction.options.getSubcommand();
        const settings = await ctx.repos.guilds.ensure(interaction.guildId);

        if (!isGuildStaff(interaction.member, settings.staff_role_ids)) {
          return interaction.reply({ embeds: [errorEmbed('Sem Permissão', 'Apenas membros da equipe/moderação podem usar este comando.')], ephemeral: true });
        }

        const me = interaction.guild.members.me;

        if (sub === 'aviso') {
          const target = interaction.options.getUser('usuario', true);
          const motivo = interaction.options.getString('motivo', true);
          await ctx.repos.moderation.addWarning({
            guildId: interaction.guildId,
            userId: target.id,
            moderatorId: interaction.user.id,
            reason: motivo,
          });
          const warnings = await ctx.repos.moderation.getWarnings(interaction.guildId, target.id, true);
          const modCase = await ctx.modService.recordAndLogCase({
            guild: interaction.guild,
            settings,
            action: 'warn',
            targetId: target.id,
            moderatorId: interaction.user.id,
            reason: motivo,
          });
          return interaction.reply({
            embeds: [
              successEmbed(
                `Aviso Aplicado (Caso #${modCase.caseNumber})`,
                `**Usuário:** <@${target.id}>\n**Motivo:** ${motivo}\n**Avisos ativos:** ${warnings.length}`
              ),
            ],
          });
        }

        if (sub === 'avisos') {
          const target = interaction.options.getUser('usuario', true);
          const warnings = await ctx.repos.moderation.getWarnings(interaction.guildId, target.id, true);
          if (!warnings.length) {
            return interaction.reply({ embeds: [baseEmbed(BRAND.COLOR_SUCCESS).setTitle(`Avisos de ${target.username}`).setDescription('Nenhum aviso ativo! ✨')] });
          }
          const lines = warnings.slice(0, 15).map((w, i) => `**${i + 1}.** ${w.reason} — por <@${w.moderator_id}>`).join('\n');
          return interaction.reply({
            embeds: [baseEmbed(BRAND.COLOR_WARNING).setTitle(`⚠️ Avisos de ${target.username} (${warnings.length})`).setDescription(truncate(lines, 4000))],
          });
        }

        if (sub === 'limpar-avisos') {
          const target = interaction.options.getUser('usuario', true);
          const count = await ctx.repos.moderation.clearWarnings(interaction.guildId, target.id);
          return interaction.reply({ embeds: [successEmbed('Avisos Limpos', `Foram removidos **${count}** aviso(s) ativo(s) de <@${target.id}>.`)] });
        }

        if (sub === 'timeout') {
          if (!me.permissions.has(PermissionFlagsBits.ModerateMembers)) {
            return interaction.reply({ embeds: [errorEmbed('Permissão Ausente', 'Preciso da permissão **Moderar Membros** para aplicar timeout.')], ephemeral: true });
          }
          const user = interaction.options.getUser('usuario', true);
          const member = await interaction.guild.members.fetch(user.id).catch(() => null);
          const check = canModerateTarget(interaction.member, member, me);
          if (!check.ok) return interaction.reply({ embeds: [errorEmbed('Ação Bloqueada', check.reason)], ephemeral: true });

          const durationMs = parseDurationMs(interaction.options.getString('duracao', true));
          if (!durationMs || durationMs > 28 * 86_400_000) {
            return interaction.reply({ embeds: [errorEmbed('Duração Inválida', 'Use formatos como `10m`, `1h`, `2d` (máximo 28 dias).')], ephemeral: true });
          }
          const motivo = interaction.options.getString('motivo') || 'Sem motivo informado';
          await member.timeout(durationMs, motivo);
          const modCase = await ctx.modService.recordAndLogCase({
            guild: interaction.guild,
            settings,
            action: 'timeout',
            targetId: user.id,
            moderatorId: interaction.user.id,
            reason: motivo,
            durationMs,
          });
          return interaction.reply({
            embeds: [successEmbed(`Timeout Aplicado (Caso #${modCase.caseNumber})`, `<@${user.id}> foi silenciado por **${formatDuration(durationMs)}**.\n**Motivo:** ${motivo}`)],
          });
        }

        if (sub === 'kick') {
          if (!interaction.memberPermissions?.has(PermissionFlagsBits.KickMembers)) {
            return interaction.reply({ embeds: [errorEmbed('Sem Permissão', 'Você precisa da permissão **Expulsar Membros**.')], ephemeral: true });
          }
          if (!me.permissions.has(PermissionFlagsBits.KickMembers)) {
            return interaction.reply({ embeds: [errorEmbed('Permissão Ausente', 'Preciso da permissão **Expulsar Membros**.')], ephemeral: true });
          }
          const user = interaction.options.getUser('usuario', true);
          const member = await interaction.guild.members.fetch(user.id).catch(() => null);
          const check = canModerateTarget(interaction.member, member, me);
          if (!check.ok) return interaction.reply({ embeds: [errorEmbed('Ação Bloqueada', check.reason)], ephemeral: true });

          const motivo = interaction.options.getString('motivo') || 'Sem motivo informado';
          await member.kick(motivo);
          const modCase = await ctx.modService.recordAndLogCase({
            guild: interaction.guild,
            settings,
            action: 'kick',
            targetId: user.id,
            moderatorId: interaction.user.id,
            reason: motivo,
          });
          return interaction.reply({ embeds: [successEmbed(`Membro Expulso (Caso #${modCase.caseNumber})`, `<@${user.id}> foi expulso.\n**Motivo:** ${motivo}`)] });
        }

        if (sub === 'ban') {
          if (!interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers)) {
            return interaction.reply({ embeds: [errorEmbed('Sem Permissão', 'Você precisa da permissão **Banir Membros**.')], ephemeral: true });
          }
          if (!me.permissions.has(PermissionFlagsBits.BanMembers)) {
            return interaction.reply({ embeds: [errorEmbed('Permissão Ausente', 'Preciso da permissão **Banir Membros**.')], ephemeral: true });
          }
          const user = interaction.options.getUser('usuario', true);
          const member = await interaction.guild.members.fetch(user.id).catch(() => null);
          if (member) {
            const check = canModerateTarget(interaction.member, member, me);
            if (!check.ok) return interaction.reply({ embeds: [errorEmbed('Ação Bloqueada', check.reason)], ephemeral: true });
          }
          const motivo = interaction.options.getString('motivo') || 'Sem motivo informado';
          await interaction.guild.members.ban(user.id, { reason: motivo });
          const modCase = await ctx.modService.recordAndLogCase({
            guild: interaction.guild,
            settings,
            action: 'ban',
            targetId: user.id,
            moderatorId: interaction.user.id,
            reason: motivo,
          });
          return interaction.reply({ embeds: [successEmbed(`Membro Banido (Caso #${modCase.caseNumber})`, `<@${user.id}> foi banido.\n**Motivo:** ${motivo}`)] });
        }

        if (sub === 'unban') {
          if (!interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers)) {
            return interaction.reply({ embeds: [errorEmbed('Sem Permissão', 'Você precisa da permissão **Banir Membros**.')], ephemeral: true });
          }
          const userId = interaction.options.getString('user_id', true).trim();
          const motivo = interaction.options.getString('motivo') || 'Revisão de banimento';
          await interaction.guild.members.unban(userId, motivo);
          const modCase = await ctx.modService.recordAndLogCase({
            guild: interaction.guild,
            settings,
            action: 'unban',
            targetId: userId,
            moderatorId: interaction.user.id,
            reason: motivo,
          });
          return interaction.reply({ embeds: [successEmbed(`Desbanido (Caso #${modCase.caseNumber})`, `Usuário \`${userId}\` foi desbanido.`)] });
        }

        if (sub === 'limpar') {
          if (!me.permissions.has(PermissionFlagsBits.ManageMessages)) {
            return interaction.reply({ embeds: [errorEmbed('Permissão Ausente', 'Preciso da permissão **Gerenciar Mensagens**.')], ephemeral: true });
          }
          const qtd = interaction.options.getInteger('quantidade', true);
          const deleted = await interaction.channel.bulkDelete(qtd, true);
          return interaction.reply({
            embeds: [successEmbed('Limpeza Concluída', `Foram apagadas **${deleted.size}** mensagem(ns) recentes.`)],
            ephemeral: true,
          });
        }

        if (sub === 'casos') {
          const cases = await ctx.repos.moderation.getRecentCases(interaction.guildId, 10);
          if (!cases.length) {
            return interaction.reply({ embeds: [baseEmbed(BRAND.COLOR_MOD).setTitle('Casos de Moderação').setDescription('Nenhum caso registrado ainda.')], ephemeral: true });
          }
          const lines = cases.map((c) => `**#${c.case_number}** \`${c.action}\` — <@${c.user_id}> por <@${c.moderator_id}> (${truncate(c.reason, 80)})`).join('\n');
          return interaction.reply({ embeds: [baseEmbed(BRAND.COLOR_MOD).setTitle('🛡️ Últimos Casos').setDescription(lines)], ephemeral: true });
        }

        if (sub === 'palavra-proibida') {
          const acao = interaction.options.getString('acao', true);
          const termo = interaction.options.getString('termo', true).trim().toLowerCase();
          const list = new Set(settings.automod_bad_words || []);
          if (acao === 'add') list.add(termo);
          else list.delete(termo);
          await ctx.repos.guilds.update(interaction.guildId, { automod_bad_words: [...list] });
          return interaction.reply({
            embeds: [successEmbed('Filtro Atualizado', `Termo \`${termo}\` ${acao === 'add' ? 'adicionado ao' : 'removido do'} AutoMod. Total: **${list.size}**.`)],
            ephemeral: true,
          });
        }
      },
    },
  ];
}
