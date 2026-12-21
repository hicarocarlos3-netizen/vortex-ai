import { DISCORD_LIMITS } from '../config/constants.js';

export function splitMessage(text, maxLength = DISCORD_LIMITS.MESSAGE_MAX) {
  const input = String(text ?? '');
  if (!input.length) return [''];
  if (input.length <= maxLength) return [input];

  const chunks = [];
  let remaining = input;
  let openFenceLang = null;

  while (remaining.length > 0) {
    if (remaining.length <= maxLength) {
      chunks.push(remaining);
      break;
    }

    const sliceLimit = openFenceLang !== null ? maxLength - 8 : maxLength;
    let splitIdx = remaining.lastIndexOf('\n\n', sliceLimit);
    if (splitIdx < sliceLimit * 0.4) {
      splitIdx = remaining.lastIndexOf('\n', sliceLimit);
    }
    if (splitIdx < sliceLimit * 0.4) {
      splitIdx = remaining.lastIndexOf(' ', sliceLimit);
    }
    if (splitIdx <= 0) {
      splitIdx = sliceLimit;
    }

    let chunk = remaining.slice(0, splitIdx).trimEnd();
    remaining = remaining.slice(splitIdx).trimStart();

    // Preserve markdown code fences across message splits
    const fences = chunk.match(/```[a-zA-Z0-9_-]*/g) || [];
    let activeLang = openFenceLang;
    for (const marker of fences) {
      if (activeLang === null) {
        activeLang = marker.slice(3) || '';
      } else {
        activeLang = null;
      }
    }

    if (activeLang !== null) {
      chunk += '\n```';
      remaining = `\`\`\`${activeLang}\n${remaining}`;
      openFenceLang = activeLang;
    } else {
      openFenceLang = null;
    }

    if (chunk.length > maxLength) {
      chunk = chunk.slice(0, maxLength);
    }
    chunks.push(chunk);
  }

  return chunks;
}

export function truncate(text, maxLength = 100) {
  const str = String(text ?? '');
  if (str.length <= maxLength) return str;
  return `${str.slice(0, Math.max(0, maxLength - 1))}…`;
}

export function stripAccents(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizeText(str) {
  return stripAccents(str).toLowerCase().trim();
}

export function safeMentionEscape(str) {
  return String(str ?? '')
    .replace(/@everyone/gi, '@\u200beveryone')
    .replace(/@here/gi, '@\u200bhere');
}

export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0) parts.push(`${mins}m`);
  if (secs > 0 || parts.length === 0) parts.push(`${secs}s`);
  return parts.join(' ');
}

export function parseDurationMs(input) {
  if (!input) return null;
  const match = String(input)
    .trim()
    .toLowerCase()
    .match(/^(\d+)\s*(s|seg|m|min|h|hr|d|dia|dias)?$/);
  if (!match) return null;
  const amount = Number.parseInt(match[1], 10);
  const unit = match[2] || 'm';
  if (amount <= 0) return null;
  const multipliers = {
    s: 1000,
    seg: 1000,
    m: 60_000,
    min: 60_000,
    h: 3_600_000,
    hr: 3_600_000,
    d: 86_400_000,
    dia: 86_400_000,
    dias: 86_400_000,
  };
  return amount * (multipliers[unit] || 60_000);
}
