import { SHOP_ITEMS } from '../../config/constants.js';
import { checkNewAchievements } from './xp.js';

const DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const REP_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export class EconomyService {
  constructor(repos, xpService) {
    this.repos = repos;
    this.xpService = xpService;
  }

  async claimDaily(guildId, userId, now = Date.now()) {
    const user = await this.repos.users.ensure(guildId, userId);
    if (user.last_daily) {
      const elapsed = now - new Date(user.last_daily).getTime();
      if (elapsed < DAILY_COOLDOWN_MS) {
        return { ok: false, remainingMs: DAILY_COOLDOWN_MS - elapsed };
      }
    }
    const reward = 150 + Math.floor(Math.random() * 151); // 150-300 coins
    const newCoins = user.coins + reward;
    const { achievements, unlocked } = checkNewAchievements({ ...user, coins: newCoins });
    const updated = await this.repos.users.update(guildId, userId, {
      coins: newCoins,
      last_daily: new Date(now).toISOString(),
      achievements,
    });
    return { ok: true, reward, user: updated, unlocked };
  }

  async transfer(guildId, fromId, toId, amount) {
    const value = Math.floor(Number(amount));
    if (!Number.isFinite(value) || value <= 0) {
      return { ok: false, error: 'Informe um valor positivo de moedas.' };
    }
    if (String(fromId) === String(toId)) {
      return { ok: false, error: 'Você não pode transferir moedas para si mesmo.' };
    }
    const sender = await this.repos.users.ensure(guildId, fromId);
    if (sender.coins < value) {
      return { ok: false, error: `Saldo insuficiente. Você possui **${sender.coins}** moedas.` };
    }
    const receiver = await this.repos.users.ensure(guildId, toId);
    await this.repos.users.update(guildId, fromId, { coins: sender.coins - value });
    const newReceiverCoins = receiver.coins + value;
    const { achievements } = checkNewAchievements({ ...receiver, coins: newReceiverCoins });
    await this.repos.users.update(guildId, toId, { coins: newReceiverCoins, achievements });
    return { ok: true, amount: value, senderBalance: sender.coins - value, receiverBalance: newReceiverCoins };
  }

  async giveReputation(guildId, fromId, toId, now = Date.now()) {
    if (String(fromId) === String(toId)) {
      return { ok: false, error: 'Você não pode dar reputação para si mesmo.' };
    }
    const giver = await this.repos.users.ensure(guildId, fromId);
    if (giver.last_rep_given) {
      const elapsed = now - new Date(giver.last_rep_given).getTime();
      if (elapsed < REP_COOLDOWN_MS) {
        return { ok: false, remainingMs: REP_COOLDOWN_MS - elapsed };
      }
    }
    const receiver = await this.repos.users.ensure(guildId, toId);
    const newRep = receiver.reputation + 1;
    const { achievements, unlocked } = checkNewAchievements({ ...receiver, reputation: newRep });
    await this.repos.users.update(guildId, fromId, { last_rep_given: new Date(now).toISOString() });
    const updatedReceiver = await this.repos.users.update(guildId, toId, { reputation: newRep, achievements });
    return { ok: true, receiver: updatedReceiver, unlocked };
  }

  async buyItem(guildId, userId, itemId) {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return { ok: false, error: 'Item não encontrado na loja.' };

    const user = await this.repos.users.ensure(guildId, userId);
    if (user.coins < item.price) {
      return { ok: false, error: `Você precisa de **${item.price}** moedas (seu saldo: **${user.coins}**).` };
    }

    const inventory = new Set(user.inventory || []);
    if (!item.consumable && inventory.has(item.id)) {
      return { ok: false, error: `Você já possui **${item.name}** no seu inventário!` };
    }

    const newCoins = user.coins - item.price;
    const patch = { coins: newCoins };
    if (item.id === 'titulo_lenda') {
      patch.title = 'Guardião VØRTEX';
    }
    if (!item.consumable) {
      inventory.add(item.id);
      patch.inventory = [...inventory];
    }

    await this.repos.users.update(guildId, userId, patch);

    if (item.id === 'xp_boost' && this.xpService) {
      await this.xpService.grantXp(guildId, userId, 250);
    }

    return { ok: true, item, remainingCoins: newCoins };
  }
}
