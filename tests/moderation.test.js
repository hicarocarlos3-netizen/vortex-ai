import test from 'node:test';
import assert from 'node:assert/strict';
import { AutomodDetector } from '../src/systems/moderation/detector.js';

const baseSettings = {
  automod_enabled: true,
  automod_spam: true,
  automod_scam: true,
  automod_profanity: true,
  automod_invites: true,
  automod_mentions: true,
  automod_caps: true,
  automod_bad_words: ['termo-banido'],
};

test('Automod detecta flood e mensagens repetidas', () => {
  const det = new AutomodDetector();
  let violations = [];
  for (let i = 0; i < 5; i++) {
    violations = det.check({ guildId: 'g1', authorId: 'u1', content: `msg ${i}` }, baseSettings, 1000 + i * 500);
  }
  assert.ok(violations.some((v) => v.type === 'spam_flood'));

  const detDup = new AutomodDetector();
  for (let i = 0; i < 3; i++) {
    violations = detDup.check({ guildId: 'g1', authorId: 'u2', content: 'compre aqui agora' }, baseSettings, 1000 + i * 3000);
  }
  assert.ok(violations.some((v) => v.type === 'spam_duplicate'));
});

test('Automod detecta golpes/phishing, convites, menções, caps e palavras proibidas', () => {
  const det = new AutomodDetector();

  const scam = det.check({ guildId: 'g1', authorId: 'u1', content: 'FREE NITRO clique em https://dlscord.com/gift' }, baseSettings);
  assert.ok(scam.some((v) => v.type === 'scam_phishing' && v.severity === 'high'));

  const inv = det.check({ guildId: 'g1', authorId: 'u2', content: 'entre em discord.gg/abc123' }, baseSettings);
  assert.ok(inv.some((v) => v.type === 'invite_link'));

  const men = det.check({ guildId: 'g1', authorId: 'u3', content: 'oi', mentionCount: 6 }, baseSettings);
  assert.ok(men.some((v) => v.type === 'mass_mention'));

  const caps = det.check({ guildId: 'g1', authorId: 'u4', content: 'POR FAVOR ME AJUDA AGORA MESMO' }, baseSettings);
  assert.ok(caps.some((v) => v.type === 'excessive_caps'));

  const bad = det.check({ guildId: 'g1', authorId: 'u5', content: 'isso tem termo-banido aqui' }, baseSettings);
  assert.ok(bad.some((v) => v.type === 'inappropriate_content'));

  const clean = det.check({ guildId: 'g1', authorId: 'u6', content: 'Bom dia pessoal, tudo tranquilo?' }, baseSettings);
  assert.equal(clean.length, 0);
});
