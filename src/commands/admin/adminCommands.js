import { SlashCommandBuilder } from 'discord.js';
import { BRAND } from '../../config/constants.js';
import { FUN_COMMAND_DEFS } from '../../systems/fun/vParser.js';
import { buildPanelPayload } from '../../systems/panel/service.js';
import { baseEmbed, errorEmbed } from '../../utils/embeds.js';
import { isGuildAdmin } from '../../utils/permissions.js';
import { formatDuration } from '../../utils/text.js';

export function buildAdminCommands() {
  const painel = {
    category: 'admin',
    data: new SlashCommandBuilder()
      .setName('painel')
      .setDescription('Abre o painel interativo de configuração do VØRTEX AI neste servidor.')
      .setDMPermission(false),
    async execute(interaction, ctx) {
      if (!isGuildAdmin(interaction.member)) {
        return interaction.reply({
          embeds: [errorEmbed('Apenas Administradores', 'Você precisa ser administrador (ou dono do bot) para acessar o painel de configuração.')],
          ephemeral: true,
        });
      }
      const payload = await buildPanelPayload({
        guild: interaction.guild,
        client: interaction.client,
        repos: ctx.repos,
        aiEngine: ctx.aiEngine,
        section: 'overview',
      });
      return interaction.reply({ ...payload, ephemeral: true });
    },
  };

  const ajuda = {
    category: 'admin',
    data: new SlashCommandBuilder()
      .setName('ajuda')
      .setDescription('Mostra todos os sistemas e comandos do VØRTEX AI.'),
    async execute(interaction) {
      const vList = FUN_COMMAND_DEFS.map((d) => `\`${d.vName}\``).join(', ');
      return interaction.reply({
        embeds: [
          baseEmbed(BRAND.COLOR_PRIMARY)
            .setTitle('🌀 VØRTEX AI — Central de Comandos')
            .setDescription('Mencione **@VØRTEX AI** ou diga **vortex** em qualquer canal permitido para conversar naturalmente!')
            .addFields(
              {
                name: '🤖 Inteligência Artificial & Ferramentas',
                value: '`/ia` `/memoria` `/resumir` `/traduzir` `/pesquisar` `/codigo` `/clima` `/github` `/personalidade`',
              },
              {
                name: '🎉 Diversão (Slash)',
                value: FUN_COMMAND_DEFS.map((d) => `\`/${d.name}\``).join(', '),
              },
              {
                name: '⚡ Sistema V (SEM barra — exige menção ou resposta nos comandos sociais)',
                value: vList,
              },
              {
                name: '👥 Comunidade & Economia',
                value: '`/perfil` `/ranking` `/rep` `/saldo` `/diario` `/pagar` `/loja` `/comprar` `/enquete` `/jogo` `/conquistas`',
              },
              {
                name: '🎫 Tickets • 🛡️ Moderação • ⚙️ Painel',
                value: '`/ticket` `/mod` `/painel` `/status` `/dono` *(restrito ao dono da aplicação)*',
              }
            ),
        ],
      });
    },
  };

  const status = {
    category: 'admin',
    data: new SlashCommandBuilder()
      .setName('status')
      .setDescription('Mostra saúde, latência, banco de dados e estatísticas do VØRTEX AI.'),
    async execute(interaction, ctx) {
      const dbOk = await ctx.db.ping();
      const providers = await ctx.aiEngine.getConfiguredProviders();
      const ready = providers.filter((p) => p.ready).map((p) => p.provider);
      const memMB = Math.round(process.memoryUsage().rss / 1024 / 1024);

      return interaction.reply({
        embeds: [
          baseEmbed(dbOk ? BRAND.COLOR_SUCCESS : BRAND.COLOR_WARNING)
            .setTitle(`📡 Status — ${BRAND.NAME} v${BRAND.VERSION}`)
            .addFields(
              { name: 'Latência Discord', value: `${interaction.client.ws?.ping ?? '?'}ms`, inline: true },
              { name: 'Uptime', value: formatDuration(process.uptime() * 1000), inline: true },
              { name: 'Memória', value: `${memMB} MB`, inline: true },
              { name: 'Servidores', value: `${interaction.client.guilds?.cache?.size ?? 0}`, inline: true },
              { name: 'Banco de Dados', value: `${dbOk ? '✅' : '❌'} ${ctx.db.dialect}`, inline: true },
              { name: 'Provedores IA Ativos', value: ready.length ? ready.join(', ') : 'Nenhum configurado', inline: true }
            ),
        ],
      });
    },
  };

  return [painel, ajuda, status];
}
