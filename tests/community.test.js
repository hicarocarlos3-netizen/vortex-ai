import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../src/database/index.js';
import { createRepositories } from '../src/database/repositories/index.js';
import { EconomyService } from '../src/systems/community/economy.js';
import { XPService, levelFromXp } from '../src/systems/community/xp.js';

test('XP curve e conquistas automáticas funcionam corretamente', async () => {
  assert.equal(levelFromXp(0), 1);
  assert.equal(levelFromXp(100), 2);
  assert.equal(levelFromXp(900), 4);

  const db = await createDatabase({ client: 'sqlite', sqlitePath: ':memory:' });
  const repos = createRepositories(db);
  const xp = new XPService(repos);

  const res = await xp.grantXp('g1', 'u1', 150);
  assert.equal(res.leveledUp, true);
  assert.equal(res.newLevel, 2);
  assert.ok(res.unlocked.some((a) => a.id === 'primeiro_passo'));

  await db.close();
});

test('Economia: diário, transferência, reputação e loja respeitam saldo e cooldowns', async () => {
  const db = await createDatabase({ client: 'sqlite', sqlitePath: ':memory:' });
  const repos = createRepositories(db);
  const xp = new XPService(repos);
  const eco = new EconomyService(repos, xp);

  const t0 = Date.parse('2026-06-01T12:00:00Z');
  const d1 = await eco.claimDaily('g1', 'u1', t0);
  assert.equal(d1.ok, true);
  const d2 = await eco.claimDaily('g1', 'u1', t0 + 60_000);
  assert.equal(d2.ok, false);
  assert.ok(d2.remainingMs > 0);

  const badTransfer = await eco.transfer('g1', 'u1', 'u2', 999999);
  assert.equal(badTransfer.ok, false);

  const goodTransfer = await eco.transfer('g1', 'u1', 'u2', 50);
  assert.equal(goodTransfer.ok, true);

  const rep1 = await eco.giveReputation('g1', 'u1', 'u2', t0);
  assert.equal(rep1.ok, true);
  const rep2 = await eco.giveReputation('g1', 'u1', 'u2', t0 + 5000);
  assert.equal(rep2.ok, false);

  await repos.users.update('g1', 'u1', { coins: 1000 });
  const buy = await eco.buyItem('g1', 'u1', 'badge_vip');
  assert.equal(buy.ok, true);
  const dupBuy = await eco.buyItem('g1', 'u1', 'badge_vip');
  assert.equal(dupBuy.ok, false);

  await db.close();
});
