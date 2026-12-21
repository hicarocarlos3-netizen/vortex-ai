import { EmbedBuilder } from 'discord.js';
import { BRAND } from '../config/constants.js';
import { truncate } from './text.js';

export function baseEmbed(color = BRAND.COLOR_PRIMARY) {
  return new EmbedBuilder()
    .setColor(color)
    .setFooter({ text: BRAND.FOOTER })
    .setTimestamp();
}

export function successEmbed(title, description) {
  return baseEmbed(BRAND.COLOR_SUCCESS)
    .setTitle(truncate(`✅ ${title}`, 256))
    .setDescription(truncate(description, 4096));
}

export function errorEmbed(title, description) {
  return baseEmbed(BRAND.COLOR_ERROR)
    .setTitle(truncate(`❌ ${title}`, 256))
    .setDescription(truncate(description, 4096));
}

export function warningEmbed(title, description) {
  return baseEmbed(BRAND.COLOR_WARNING)
    .setTitle(truncate(`⚠️ ${title}`, 256))
    .setDescription(truncate(description, 4096));
}

export function infoEmbed(title, description) {
  return baseEmbed(BRAND.COLOR_INFO)
    .setTitle(truncate(`ℹ️ ${title}`, 256))
    .setDescription(truncate(description, 4096));
}

export function funEmbed(title, description, imageUrl = null, footerExtra = null) {
  const embed = baseEmbed(BRAND.COLOR_FUN)
    .setTitle(truncate(title, 256))
    .setDescription(truncate(description, 4096));
  if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
    embed.setImage(imageUrl);
  }
  if (footerExtra) {
    embed.setFooter({ text: `${BRAND.NAME} • ${footerExtra}` });
  }
  return embed;
}
