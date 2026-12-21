import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDatabase } from '../src/database/index.js';
import { createRepositories } from '../src/database/repositories/index.js';

test('Dados persistem completamente após fechar e reabrir o banco de dados', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vortex-db-test-'));
  const dbFile = path.join(tmpDir, 'test.sqlite');

  try {
    // Session 1: write across all repositories
    const db1 = await createDatabase({ client: 'sqlite', sqlitePath: dbFile });
    const r1 = createRepositories(db1);

    await r1.guilds.update('g1', { ai_personality: 'tecnico', ai_channels: ['c1', 'c2'], automod_invites: true });
    await r1.memory.addMessage({ guildId: 'g1', channelId: 'c1', userId: 'u1', role: 'user', authorName: 'Alice', content: 'Oi!' });
    await r1.memory.setSummary('g1', 'c1', 'Conversa sobre Node.js.');
    await r1.users.update('g1', 'u1', { xp: 500, level: 3, coins: 777, reputation: 4, achievements: ['primeiro_passo'] });
    const ticket = await r1.tickets.create({ guildId: 'g1', channelId: 'tc1', ownerId: 'u1', category: 'financeiro', financialFlag: true });
    await r1.tickets.addMessage({ ticketId: ticket.id, authorId: 'u1', authorTag: 'Alice', content: 'Ajuda com compra' });
    await r1.moderation.addWarning({ guildId: 'g1', userId: 'u2', moderatorId: 'mod1', reason: 'Spam' });
    await r1.moderation.addCase({ guildId: 'g1', action: 'warn', userId: 'u2', moderatorId: 'mod1', reason: 'Spam' });
    const poll = await r1.community.createPoll({ guildId: 'g1', channelId: 'c1', creatorId: 'u1', question: 'Melhor lang?', options: ['JS', 'TS'] });
    await r1.community.votePoll(poll.id, 'u1', 0);
    await r1.botConfig.setIntegration({ id: 'ai_openai', name: 'OpenAI', enabled: true, apiKey: 'sk-test-secret-123456' });
    await r1.botConfig.addBlacklist({ targetId: 'bad1', targetType: 'user', reason: 'Abuso', addedBy: 'owner1' });

    await db1.close();

    // Session 2: reopen and assert everything survived restart!
    const db2 = await createDatabase({ client: 'sqlite', sqlitePath: dbFile });
    const r2 = createRepositories(db2);

    const g = await r2.guilds.ensure('g1');
    assert.equal(g.ai_personality, 'tecnico');
    assert.deepEqual(g.ai_channels, ['c1', 'c2']);
    assert.equal(g.automod_invites, true);

    const mem = await r2.memory.getRecent('c1', 10);
    assert.equal(mem.length, 1);
    assert.equal(mem[0].content, 'Oi!');
    assert.equal(await r2.memory.getSummary('c1'), 'Conversa sobre Node.js.');

    const u = await r2.users.ensure('g1', 'u1');
    assert.equal(u.xp, 500);
    assert.equal(u.coins, 777);
    assert.deepEqual(u.achievements, ['primeiro_passo']);

    const t = await r2.tickets.getByChannel('tc1');
    assert.equal(t.financial_flag, true);
    assert.equal((await r2.tickets.getMessages(t.id)).length, 1);

    assert.equal((await r2.moderation.getWarnings('g1', 'u2')).length, 1);
    assert.equal((await r2.moderation.getRecentCases('g1', 5))[0].case_number, 1);

    const pollRes = await r2.community.getPollResults(poll.id);
    assert.equal(pollRes.total, 1);
    assert.equal(pollRes.counts[0], 1);

    assert.equal(await r2.botConfig.getIntegrationApiKey('ai_openai'), 'sk-test-secret-123456');
    assert.ok(await r2.botConfig.isBlacklisted('bad1'));

    await db2.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
