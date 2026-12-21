import { ActivityType, SlashCommandBuilder } from 'discord.js';
import { BRAND } from '../../config/constants.js';
import { INTEGRATION_CATALOG } from '../../integrations/manager.js';
import { baseEmbed, errorEmbed, successEmbed, warningEmbed } from '../../utils/embeds.js';
import { formatDuration } from '../../utils/text.js';

export function buildOwnerCommands() {
  return [
    {
      category: 'owner',
      data: new SlashCommandBuilder()
        .setName('dono')
        .setDescription('🔒 Controle global exclusivo do dono da aplicação VØRTEX AI.')
        .addSubcommand((s) => s.setName('status').setDescription('Exibe diagnósticos privados, integrações e estatísticas globais.'))
        .addSubcommand((s) =>
          s
            .setName('ia')
            .setDescription('Altera configurações globais de inteligência artificial.')
            .addStringOption((o) =>
              o
                .setName('provedor')
                .setDescription('Provedor primário')
                .addChoices(
                  { name: 'OpenAI', value: 'openai' },
                  { name: 'Google Gemini', value: 'gemini' },
                  { name: 'Anthropic Claude', value: 'anthropic' },
                  { name: 'Groq', value: 'groq' },
                  { name: 'OpenAI-Compatible', value: 'compatible' }
                )
            )
            .addStringOption((o) => o.setName('modelo').setDescription('Nome exato do modelo'))
            .addNumberOption((o) => o.setName('temperatura').setDescription('0.0 a 2.0').setMinValue(0).setMaxValue(2))
            .addIntegerOption((o) => o.setName('max_tokens').setDescription('100 a 8000').setMinValue(100).setMaxValue(8000))
        )
        .addSubcommand((s) =>
          s
            .setName('integracao')
            .setDescription('Configura/ativa uma API externa (chave criptografada com AES-256-GCM).')
            .addStringOption((o) =>
              o
                .setName('id')
                .setDescription('Integração')
                .setRequired(true)
                .addChoices(...INTEGRATION_CATALOG.map((c) => ({ name: `${c.category} — ${c.name}`, value: c.id })))
            )
            .addBooleanOption((o) => o.setName('ativa').setDescription('Ativar ou desativar').setRequired(true))
            .addStringOption((o) => o.setName('chave').setDescription('Nova API Key (opcional, armazenada criptografada)'))
        )
        .addSubcommand((s) =>
          s
            .setName('manutencao')
            .setDescription('Ativa ou desativa o modo de manutenção global.')
            .addBooleanOption((o) => o.setName('ativo').setDescription('Ligar/desligar manutenção').setRequired(true))
            .addStringOption((o) => o.setName('mensagem').setDescription('Aviso exibido aos usuários'))
        )
        .addSubcommand((s) =>
          s
            .setName('blacklist')
            .setDescription('Bloqueia ou desbloqueia um usuário/servidor globalmente.')
            .addStringOption((o) => o.setName('acao').setDescription('add ou remove').setRequired(true).addChoices({ name: 'Bloquear', value: 'add' }, { name: 'Desbloquear', value: 'remove' }))
            .addStringOption((o) => o.setName('id').setDescription('ID do usuário ou servidor').setRequired(true))
            .addStringOption((o) => o.setName('motivo').setDescription('Motivo'))
        )
        .addSubcommand((s) =>
          s
            .setName('presenca')
            .setDescription('Altera o status/atividade exibido pelo bot.')
            .addStringOption((o) => o.setName('texto').setDescription('Texto da atividade').setRequired(true).setMaxLength(100))
        )
        .addSubcommand((s) => s.setName('reiniciar').setDescription('Reinicia o processo do VØRTEX AI com segurança (requer PM2/Docker).'))
        .addSubcommand((s) => s.setName('desligar').setDescription('Desliga o bot de forma limpa (graceful shutdown).')),
      async execute(interaction, ctx) {
        // Strict owner enforcement on EVERY subcommand
        ctx.ownerService.assertOwner(interaction.user.id);
        const sub = interaction.options.getSubcommand();

        if (sub === 'status') {
          const data = await ctx.ownerService.getPrivateStatus(interaction.user.id);
          const intLines = data.integrations
            .map((i) => `${i.configured ? (i.enabled ? '🟢' : '🟡') : '⚪'} **${i.name}** — ${i.source}`)
            .join('\n');

          return interaction.reply({
            embeds: [
              baseEmbed(BRAND.COLOR_OWNER)
                .setTitle('👑 Diagnóstico Privado — Dono VØRTEX AI')
                .addFields(
                  { name: 'Provedor Primário', value: `${data.runtime.primary} (temp: ${data.runtime.temperature}, max: ${data.runtime.maxTokens})`, inline: true },
                  { name: 'Manutenção', value: data.maintenance ? '🟠 ATIVA' : '🟢 Normal', inline: true },
                  { name: 'Uptime / Memória', value: `${formatDuration(data.uptimeSec * 1000)} • ${data.memoryMB}MB`, inline: true },
                  { name: 'Servidores / Usuários', value: `${data.guilds} • ${data.totalUsers}`, inline: true },
                  { name: 'Tickets (Abertos/Total)', value: `${data.tickets.open} / ${data.tickets.total}`, inline: true },
                  { name: 'Blacklist', value: `${data.blacklistCount}`, inline: true },
                  { name: 'Integrações', value: intLines }
                ),
            ],
            ephemeral: true,
          });
        }

        if (sub === 'ia') {
          const runtime = await ctx.ownerService.setGlobalAI({
            actorId: interaction.user.id,
            provider: interaction.options.getString('provedor'),
            model: interaction.options.getString('modelo'),
            temperature: interaction.options.getNumber('temperatura'),
            maxTokens: interaction.options.getInteger('max_tokens'),
          });
          return interaction.reply({
            embeds: [
              successEmbed(
                'Configuração Global de IA Atualizada',
                `**Ordem de provedores:** ${runtime.order.join(' → ')}\n**Temperatura:** ${runtime.temperature}\n**Max tokens:** ${runtime.maxTokens}`
              ),
            ],
            ephemeral: true,
          });
        }

        if (sub === 'integracao') {
          const id = interaction.options.getString('id', true);
          const enabled = interaction.options.getBoolean('ativa', true);
          const apiKey = interaction.options.getString('chave');
          const saved = await ctx.ownerService.setIntegration({
            actorId: interaction.user.id,
            id,
            apiKey: apiKey || null,
            enabled,
          });
          return interaction.reply({
            embeds: [
              successEmbed(
                'Integração Atualizada',
                `**${saved.name}** agora está **${saved.enabled ? 'ativa' : 'desativada'}**.\nChave salva criptografada: ${saved.hasKey ? '✅ Sim (AES-256-GCM)' : 'Não alterada'}.`
              ),
            ],
            ephemeral: true,
          });
        }

        if (sub === 'manutencao') {
          const ativo = interaction.options.getBoolean('ativo', true);
          const msg = interaction.options.getString('mensagem') || '';
          await ctx.ownerService.setMaintenance({ actorId: interaction.user.id, enabled: ativo, message: msg });
          return interaction.reply({
            embeds: [warningEmbed('Modo de Manutenção', ativo ? '🟠 O bot entrou em **modo de manutenção**.' : '🟢 O bot voltou ao **modo normal**!')],
            ephemeral: true,
          });
        }

        if (sub === 'blacklist') {
          const acao = interaction.options.getString('acao', true);
          const targetId = interaction.options.getString('id', true).trim();
          const reason = interaction.options.getString('motivo') || '';
          if (acao === 'add') {
            await ctx.repos.botConfig.addBlacklist({
              targetId,
              targetType: 'auto',
              reason,
              addedBy: interaction.user.id,
            });
            return interaction.reply({ embeds: [successEmbed('Blacklist', `ID \`${targetId}\` bloqueado globalmente.`)], ephemeral: true });
          }
          const ok = await ctx.repos.botConfig.removeBlacklist(targetId);
          return interaction.reply({
            embeds: [ok ? successEmbed('Blacklist', `ID \`${targetId}\` removido da blacklist.`) : errorEmbed('Não encontrado', `ID \`${targetId}\` não está na blacklist.`)],
            ephemeral: true,
          });
        }

        if (sub === 'presenca') {
          const texto = interaction.options.getString('texto', true);
          interaction.client.user?.setPresence({
            activities: [{ name: texto, type: ActivityType.Watching }],
            status: 'online',
          });
          await ctx.repos.botConfig.set('global.presenceText', texto);
          return interaction.reply({ embeds: [successEmbed('Presença Atualizada', `Novo status: *${texto}*`)], ephemeral: true });
        }

        if (sub === 'reiniciar') {
          await interaction.reply({ embeds: [warningEmbed('Reiniciando', '🔄 Executando encerramento seguro para reinício automático...')], ephemeral: true });
          await ctx.ownerService.restart(interaction.user.id);
          return;
        }

        if (sub === 'desligar') {
          await interaction.reply({ embeds: [warningEmbed('Desligando', '🛑 Encerrando conexões e desligando o VØRTEX AI com segurança.')], ephemeral: true });
          await ctx.ownerService.shutdown(interaction.user.id);
        }
      },
    },
  ];
}
