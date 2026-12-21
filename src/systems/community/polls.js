import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { BRAND } from '../../config/constants.js';
import { baseEmbed } from '../../utils/embeds.js';
import { truncate } from '../../utils/text.js';

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

function makeBar(pct) {
  const filled = Math.round((pct / 100) * 12);
  return '█'.repeat(filled) + '░'.repeat(Math.max(0, 12 - filled));
}

export function buildPollPayload({ poll, counts, total }) {
  const lines = poll.options.map((opt, idx) => {
    const c = counts[idx] || 0;
    const pct = total > 0 ? Math.round((c / total) * 100) : 0;
    return `${NUMBER_EMOJIS[idx] || `${idx + 1}.`} **${opt}**\n${makeBar(pct)} \`${pct}%\` (${c} voto${c === 1 ? '' : 's'})`;
  });

  const embed = baseEmbed(poll.closed ? BRAND.COLOR_MOD : BRAND.COLOR_INFO)
    .setTitle(truncate(`📊 ${poll.question}`, 256))
    .setDescription(lines.join('\n\n'))
    .addFields(
      { name: 'Total de votos', value: `${total}`, inline: true },
      { name: 'Status', value: poll.closed ? '🔒 Encerrada' : '🟢 Aberta', inline: true }
    );

  const rows = [];
  for (let i = 0; i < poll.options.length; i += 5) {
    const row = new ActionRowBuilder();
    poll.options.slice(i, i + 5).forEach((opt, offset) => {
      const idx = i + offset;
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`poll:vote:${poll.id}:${idx}`)
          .setLabel(truncate(opt, 60))
          .setEmoji(NUMBER_EMOJIS[idx] || '🗳️')
          .setStyle(ButtonStyle.Primary)
          .setDisabled(poll.closed)
      );
    });
    rows.push(row);
  }

  return { embeds: [embed], components: rows };
}
