import { normalizeText } from '../../utils/text.js';

const SCAM_PATTERNS = [
  { name: 'fake_nitro', regex: /\b(free\s*nitro|nitro\s*gr[aá]tis|claim\s*nitro|discord\s*gift|steam\s*gift)\b/i },
  { name: 'suspicious_domain', regex: /(discrod|dlscord|disc0rd|discorcl|steann|steamcommunitiy|stearncommunity|nitro-free|free-nitro|gift-discord)\.[a-z]{2,}/i },
  { name: 'crypto_scam', regex: /\b(dobrar\s*pix|urubu\s*do\s*pix|ganhe\s*r\$\s*\d{3,}|crypto\s*giveaway|airdrop\s*garantido|wallet\s*connect\s*claim)\b/i },
  { name: 'token_grab', regex: /\b(mande\s*seu\s*token|envie\s*seu\s*c[oó]digo\s*2fa|qr\s*code\s*verificação\s*nitro)\b/i },
  { name: 'shortener_phish', regex: /https?:\/\/(bit\.ly|tinyurl\.com|cutt\.ly|is\.gd)\/\S+.*(nitro|steam|pix|premio|prêmio|gift)/i },
];

const DEFAULT_BAD_WORDS = [
  'vadia',
  'arrombado',
  'desgracado',
  'filho da puta',
  'se mata',
  'vai se matar',
];

const DISCORD_INVITE_REGEX = /(discord\.gg\/|discord(?:app)?\.com\/invite\/)[a-zA-Z0-9-]+/i;

export class AutomodDetector {
  constructor() {
    this.userHistory = new Map(); // `${guildId}:${userId}` -> [{ ts, content }]
  }

  check(message, settings, now = Date.now()) {
    const violations = [];
    if (!settings?.automod_enabled) return violations;

    const content = String(message.content || '');
    const norm = normalizeText(content);
    const key = `${message.guildId}:${message.authorId}`;

    // 1) Spam & flood detection (5+ messages in 5s or 3 identical in 15s)
    if (settings.automod_spam) {
      const history = (this.userHistory.get(key) || []).filter((h) => now - h.ts < 15_000);
      history.push({ ts: now, content: norm });
      this.userHistory.set(key, history);

      const recent5s = history.filter((h) => now - h.ts < 5_000);
      const duplicates = norm.length >= 4 ? history.filter((h) => h.content === norm) : [];

      if (recent5s.length >= 5) {
        violations.push({ type: 'spam_flood', severity: 'medium', reason: 'Flood de mensagens detectado (envio rápido demais).' });
      } else if (duplicates.length >= 3) {
        violations.push({ type: 'spam_duplicate', severity: 'medium', reason: 'Mensagens repetidas detectadas (spam).' });
      }
    }

    // 2) Scam / phishing detection
    if (settings.automod_scam && content) {
      for (const pat of SCAM_PATTERNS) {
        if (pat.regex.test(content)) {
          violations.push({
            type: 'scam_phishing',
            severity: 'high',
            reason: `Possível tentativa de golpe/phishing detectada (${pat.name}).`,
          });
          break;
        }
      }
    }

    // 3) Discord invite links
    if (settings.automod_invites && DISCORD_INVITE_REGEX.test(content)) {
      violations.push({
        type: 'invite_link',
        severity: 'low',
        reason: 'Link de convite de outro servidor do Discord não permitido.',
      });
    }

    // 4) Mass mentions
    const mentionCount = Number(message.mentionCount ?? 0);
    if (settings.automod_mentions && mentionCount >= 5) {
      violations.push({
        type: 'mass_mention',
        severity: 'medium',
        reason: `Excesso de menções em uma única mensagem (${mentionCount}).`,
      });
    }

    // 5) Excessive caps
    if (settings.automod_caps && content.length >= 16) {
      const letters = content.replace(/[^a-zA-ZÀ-ÿ]/g, '');
      if (letters.length >= 12) {
        const upper = letters.replace(/[^A-ZÀ-Ý]/g, '').length;
        if (upper / letters.length >= 0.78) {
          violations.push({
            type: 'excessive_caps',
            severity: 'low',
            reason: 'Uso excessivo de letras maiúsculas.',
          });
        }
      }
    }

    // 6) Inappropriate language / custom bad words
    if (settings.automod_profanity && norm) {
      const custom = Array.isArray(settings.automod_bad_words) ? settings.automod_bad_words : [];
      const list = [...DEFAULT_BAD_WORDS, ...custom].map(normalizeText).filter(Boolean);
      const hit = list.find((word) => {
        if (word.includes(' ')) return norm.includes(word);
        const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        return re.test(norm);
      });
      if (hit) {
        violations.push({
          type: 'inappropriate_content',
          severity: 'medium',
          reason: 'Mensagem contendo linguagem inadequada ou proibida pelo servidor.',
        });
      }
    }

    return violations;
  }

  cleanup(now = Date.now()) {
    for (const [k, list] of this.userHistory.entries()) {
      const kept = list.filter((h) => now - h.ts < 30_000);
      if (kept.length === 0) this.userHistory.delete(k);
      else this.userHistory.set(k, kept);
    }
  }
}
