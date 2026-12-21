import { SlashCommandBuilder } from 'discord.js';
import { PERSONALITIES } from '../../config/constants.js';
import { FUN_COMMAND_DEFS } from '../../systems/fun/vParser.js';

export function buildFunCommands() {
  return FUN_COMMAND_DEFS.map((def) => {
    const builder = new SlashCommandBuilder()
      .setName(def.name)
      .setDescription(def.description)
      .setDMPermission(false);

    if (def.requiresTarget || def.optionalTarget) {
      builder.addUserOption((opt) =>
        opt
          .setName('usuario')
          .setDescription(
            def.requiresTarget
              ? 'Membro alvo desta ação'
              : 'Membro para consultar (opcional)'
          )
          .setRequired(Boolean(def.requiresTarget))
      );
    }

    if (def.name === 'ship' || def.name === 'casal' || def.name === 'amizade') {
      builder.addUserOption((opt) =>
        opt
          .setName('usuario2')
          .setDescription('Segundo membro (opcional — padrão é você)')
          .setRequired(false)
      );
    }

    if (def.name === '8ball') {
      builder.addStringOption((opt) =>
        opt
          .setName('pergunta')
          .setDescription('Sua pergunta para a Bola 8 mágica')
          .setRequired(true)
          .setMaxLength(250)
      );
    } else if (def.name === 'personalidade') {
      builder.addStringOption((opt) =>
        opt
          .setName('modo')
          .setDescription('Escolha um modo de personalidade de IA para você (ou listar)')
          .setRequired(false)
          .addChoices(
            { name: 'Listar todas', value: 'listar' },
            ...Object.values(PERSONALITIES).map((p) => ({
              name: `${p.emoji} ${p.name}`,
              value: p.id,
            }))
          )
      );
      builder.addBooleanOption((opt) =>
        opt
          .setName('servidor')
          .setDescription('Aplicar como padrão do servidor (apenas Admin)')
          .setRequired(false)
      );
    } else if (def.requiresTarget && def.hasGif && !['ship', 'casal', 'amizade'].includes(def.name)) {
      builder.addStringOption((opt) =>
        opt
          .setName('mensagem')
          .setDescription('Mensagem personalizada opcional')
          .setRequired(false)
          .setMaxLength(180)
      );
    }

    return {
      category: 'fun',
      data: builder,
      /**
       * Reuses the EXACT same FunEngine.execute handler as V prefix commands!
       */
      async execute(interaction, ctx) {
        const target = interaction.options.getUser('usuario');
        const secondTarget = interaction.options.getUser('usuario2');
        let text =
          interaction.options.getString('pergunta') ||
          interaction.options.getString('mensagem') ||
          '';

        if (def.name === 'personalidade') {
          const modo = interaction.options.getString('modo');
          const applyGuild = interaction.options.getBoolean('servidor');
          if (modo) {
            text = applyGuild && modo !== 'listar' ? `servidor ${modo}` : modo;
          }
        }

        const result = await ctx.funEngine.execute(def.name, {
          guildId: interaction.guildId,
          channelId: interaction.channelId,
          author: interaction.user,
          member: interaction.member,
          target,
          secondTarget,
          text,
          via: 'slash',
        });

        const payload = {
          embeds: result.embeds || [],
          components: result.components || [],
          ephemeral: Boolean(result.ephemeral),
          allowedMentions: { parse: ['users'] },
        };

        return interaction.reply(payload);
      },
    };
  });
}
