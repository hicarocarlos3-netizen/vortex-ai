import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptSecret, encryptSecret } from '../src/config/crypto.js';
import { OwnerService } from '../src/systems/owner/service.js';
import { registerOwnerId } from '../src/utils/permissions.js';
import { RateLimiter } from '../src/utils/rateLimit.js';
import { parseDurationMs, splitMessage } from '../src/utils/text.js';
import { detectOtherBotCommandRequest, shouldRespondToOtherBot } from '../src/integrations/botInterop.js';

test('Criptografia AES-256-GCM preserva segredo perfeitamente', () => {
  const secret = 'sk-prod-super-secret-value-987654';
  const encrypted = encryptSecret(secret, 'master-key-test');
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted, 'master-key-test'), secret);
});

test('OwnerService bloqueia qualquer usuário que não seja o dono da aplicação', () => {
  registerOwnerId('owner-999');
  const svc = new OwnerService({ repos: {}, aiEngine: {}, integrationManager: {}, client: null });
  assert.throws(() => svc.assertOwner('random-user-123'), /Unauthorized/);
  assert.doesNotThrow(() => svc.assertOwner('owner-999'));
});

test('splitMessage preserva blocos de código e respeita limite de 2000 caracteres', () => {
  const big = '```js\n' + 'const x = 1;\n'.repeat(260) + '```';
  const chunks = splitMessage(big, 1900);
  assert.ok(chunks.length >= 2);
  for (const c of chunks) {
    assert.ok(c.length <= 1900);
    const fences = (c.match(/```/g) || []).length;
    assert.equal(fences % 2, 0, 'Bloco de código deve ser fechado corretamente em cada parte');
  }
});

test('RateLimiter e parseDurationMs funcionam corretamente', () => {
  const rl = new RateLimiter();
  assert.equal(rl.check('k', 2, 10_000, 1000).allowed, true);
  assert.equal(rl.check('k', 2, 10_000, 2000).allowed, true);
  assert.equal(rl.check('k', 2, 10_000, 3000).allowed, false);
  assert.equal(rl.check('k', 2, 10_000, 12_000).allowed, true);

  assert.equal(parseDurationMs('10m'), 600_000);
  assert.equal(parseDurationMs('2h'), 7_200_000);
  assert.equal(parseDurationMs('1d'), 86_400_000);
  assert.equal(parseDurationMs('invalido'), null);
});

test('botInterop detecta pedidos de comandos de outros bots e previne loops', () => {
  assert.equal(detectOtherBotCommandRequest('executa o comando /play no bot de musica'), true);
  assert.equal(detectOtherBotCommandRequest('qual a capital da França?'), false);

  const settings = { bot_interop_enabled: true, allowed_bot_ids: ['other-bot'], bot_interop_channels: [] };
  const botMsg = { author: { id: 'other-bot', bot: true }, channelId: 'c1', mentions: { users: new Map() } };
  assert.equal(shouldRespondToOtherBot(botMsg, settings, 'my-bot'), true);
  assert.equal(shouldRespondToOtherBot({ author: { id: 'my-bot', bot: true }, channelId: 'c1' }, settings, 'my-bot'), false);
});
