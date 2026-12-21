import test from 'node:test';
import assert from 'node:assert/strict';
import { FUN_COMMAND_DEFS, parseVCommand, resolveVTarget, validateVTarget } from '../src/systems/fun/vParser.js';
import { FunEngine } from '../src/systems/fun/engine.js';
import { QuizManager } from '../src/systems/community/quizzes.js';
import { XPService } from '../src/systems/community/xp.js';
import { createDatabase } from '../src/database/index.js';
import { createRepositories } from '../src/database/repositories/index.js';

const EXPECTED_21 = [
  'beijar', 'abracar', 'tapa', 'carinho', 'cafune', 'dancar', 'ship', 'casal', 'amizade',
  'meme', 'piada', 'sorte', 'roleta', 'verdade', 'desafio', 'quiz', '8ball', 'rank',
  'personalidade', 'comemorar', 'cumprimentar',
];

test('Todos os 21 comandos de diversão possuem versão Slash e prefixo V', () => {
  assert.equal(FUN_COMMAND_DEFS.length, 21);
  const names = FUN_COMMAND_DEFS.map((d) => d.name);
  for (const expected of EXPECTED_21) {
    assert.ok(names.includes(expected), `Comando ausente: ${expected}`);
    const def = FUN_COMMAND_DEFS.find((d) => d.name === expected);
    assert.equal(def.vName, `v${expected}`);
  }
});

test('parseVCommand reconhece comandos V sem barra e ignora com barra', () => {
  assert.equal(parseVCommand('/beijar @user'), null);
  assert.equal(parseVCommand('oi tudo bem'), null);
  assert.equal(parseVCommand('vbeijar @alice')?.def.name, 'beijar');
  assert.equal(parseVCommand('VABRACAR @bob')?.def.name, 'abracar');
  assert.equal(parseVCommand('vabraçar @bob')?.def.name, 'abracar');
  assert.equal(parseVCommand('vcafuné @ana')?.def.name, 'cafune');
  assert.equal(parseVCommand('vdançar @leo')?.def.name, 'dancar');
  assert.equal(parseVCommand('v8ball vou ganhar?')?.argsText, 'vou ganhar?');
});

test('validateVTarget exige outro usuário nos comandos sociais', () => {
  const beijarDef = FUN_COMMAND_DEFS.find((d) => d.name === 'beijar');
  assert.equal(validateVTarget({ def: beijarDef, authorId: '1', target: null }).ok, false);
  assert.equal(validateVTarget({ def: beijarDef, authorId: '1', target: { id: '1' } }).ok, false);
  assert.equal(validateVTarget({ def: beijarDef, authorId: '1', target: { id: '2' } }).ok, true);

  const piadaDef = FUN_COMMAND_DEFS.find((d) => d.name === 'piada');
  assert.equal(validateVTarget({ def: piadaDef, authorId: '1', target: null }).ok, true);
});

test('resolveVTarget identifica menção e resposta a mensagem', async () => {
  const targetUser = { id: '222', username: 'Bob' };
  const byMention = await resolveVTarget({
    mentions: { users: new Map([['222', targetUser]]) },
    reference: null,
  });
  assert.equal(byMention.source, 'mention');
  assert.equal(byMention.target.id, '222');

  const byReply = await resolveVTarget({
    mentions: { users: new Map(), repliedUser: { id: '333', username: 'Carol' } },
    reference: { messageId: '999' },
  });
  assert.equal(byReply.source, 'reply');
  assert.equal(byReply.target.id, '333');
});

test('FunEngine executa comandos Slash e V pela mesma função com GIF mockado', async () => {
  const db = await createDatabase({ client: 'sqlite', sqlitePath: ':memory:' });
  const repos = createRepositories(db);
  const xpService = new XPService(repos);
  const quizManager = new QuizManager(repos, xpService);
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({ results: [{ url: 'https://example.com/hug.gif' }] }),
  });
  const engine = new FunEngine({ repos, quizManager, fetchImpl: mockFetch });

  const author = { id: '10', username: 'Alice', displayName: 'Alice' };
  const target = { id: '20', username: 'Bob', displayName: 'Bob' };

  // Without target -> rejected
  const denied = await engine.execute('beijar', { guildId: 'g1', channelId: 'c1', author, target: null, via: 'v' });
  assert.equal(denied.rejected, true);

  // With target via V -> succeeds with GIF and author/target mentions
  const okV = await engine.execute('abracar', { guildId: 'g1', channelId: 'c1', author, target, via: 'v' });
  assert.ok(okV.embeds[0].data.description.includes('<@10>'));
  assert.ok(okV.embeds[0].data.description.includes('<@20>'));
  assert.equal(okV.embeds[0].data.image.url, 'https://example.com/hug.gif');

  // Same function via Slash for ship produces deterministic score
  const s1 = await engine.execute('ship', { guildId: 'g1', channelId: 'c1', author, target, via: 'slash' });
  const s2 = await engine.execute('ship', { guildId: 'g1', channelId: 'c1', author, target, via: 'v' });
  assert.equal(s1.embeds[0].data.description, s2.embeds[0].data.description);

  // Quiz button creation works
  const quiz = await engine.execute('quiz', { guildId: 'g1', channelId: 'c1', author, via: 'v' });
  assert.equal(quiz.components.length, 1);

  await db.close();
});
