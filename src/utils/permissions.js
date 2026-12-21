import { PermissionFlagsBits } from 'discord.js';
import { env } from '../config/env.js';

const cachedOwnerIds = new Set(env.OWNER_IDS);

export function registerOwnerId(id) {
  if (id) cachedOwnerIds.add(String(id));
}

export async function syncApplicationOwners(client, log) {
  try {
    if (!client?.application) return [...cachedOwnerIds];
    const app = await client.application.fetch();
    if (app.owner) {
      if (typeof app.owner.id === 'string' && !('members' in app.owner)) {
        cachedOwnerIds.add(app.owner.id);
      } else if ('members' in app.owner && app.owner.members) {
        for (const member of app.owner.members.values()) {
          if (member.id) cachedOwnerIds.add(member.id);
        }
      }
    }
    log?.info(`Proprietários da aplicação sincronizados: ${cachedOwnerIds.size}`);
  } catch (err) {
    log?.warn('Não foi possível sincronizar owner via API Discord', err.message);
  }
  return [...cachedOwnerIds];
}

export function getOwnerIds() {
  return [...cachedOwnerIds];
}

export function isBotOwner(userId, explicitOwnerIds = null) {
  if (!userId) return false;
  const id = String(userId);
  if (explicitOwnerIds) {
    return explicitOwnerIds.includes(id);
  }
  return cachedOwnerIds.has(id);
}

export function isGuildAdmin(member) {
  if (!member) return false;
  if (isBotOwner(member.id)) return true;
  if (member.guild?.ownerId === member.id) return true;
  return Boolean(
    member.permissions?.has(PermissionFlagsBits.Administrator) ||
      member.permissions?.has(PermissionFlagsBits.ManageGuild)
  );
}

export function isGuildStaff(member, staffRoleIds = []) {
  if (!member) return false;
  if (isGuildAdmin(member)) return true;
  if (
    member.permissions?.has(PermissionFlagsBits.ModerateMembers) ||
    member.permissions?.has(PermissionFlagsBits.ManageMessages) ||
    member.permissions?.has(PermissionFlagsBits.KickMembers) ||
    member.permissions?.has(PermissionFlagsBits.BanMembers)
  ) {
    return true;
  }
  if (Array.isArray(staffRoleIds) && staffRoleIds.length > 0 && member.roles?.cache) {
    return staffRoleIds.some((roleId) => member.roles.cache.has(roleId));
  }
  return false;
}

export function canModerateTarget(actor, target, botMember) {
  if (!target) return { ok: false, reason: 'Alvo não encontrado neste servidor.' };
  if (target.id === actor?.id) return { ok: false, reason: 'Você não pode aplicar essa ação em si mesmo.' };
  if (target.id === botMember?.id) return { ok: false, reason: 'Não posso aplicar essa ação em mim mesmo.' };
  if (target.guild?.ownerId === target.id) {
    return { ok: false, reason: 'Não é possível moderar o dono do servidor.' };
  }
  if (actor && actor.guild?.ownerId !== actor.id && !isBotOwner(actor.id)) {
    if (actor.roles?.highest && target.roles?.highest && actor.roles.highest.position <= target.roles.highest.position) {
      return { ok: false, reason: 'Seu cargo é igual ou inferior ao do usuário alvo.' };
    }
  }
  if (botMember?.roles?.highest && target.roles?.highest && botMember.roles.highest.position <= target.roles.highest.position) {
    return { ok: false, reason: 'Meu cargo é igual ou inferior ao do usuário alvo.' };
  }
  return { ok: true };
}
