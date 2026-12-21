import { stripAccents } from '../../utils/text.js';

export const FUN_COMMAND_DEFS = Object.freeze([
  { name: 'beijar', vName: 'vbeijar', description: 'Manda um beijo para outro membro!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'abracar', vName: 'vabracar', description: 'Dá um abraço apertado em outro membro!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'tapa', vName: 'vtapa', description: 'Dá um tapinha cômico em outro membro!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'carinho', vName: 'vcarinho', description: 'Faz carinho em outro membro!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'cafune', vName: 'vcafune', description: 'Faz um cafuné relaxante em outro membro!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'dancar', vName: 'vdancar', description: 'Puxa outro membro para dançar!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'ship', vName: 'vship', description: 'Calcula o nível de compatibilidade/ship entre duas pessoas!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'casal', vName: 'vcasal', description: 'Avalia o potencial de casal entre você e outro membro!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'amizade', vName: 'vamizade', description: 'Calcula o nível de amizade entre você e outro membro!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'comemorar', vName: 'vcomemorar', description: 'Comemora uma vitória ou conquista com outro membro!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'cumprimentar', vName: 'vcumprimentar', description: 'Cumprimenta outro membro com estilo!', requiresTarget: true, disallowSelf: true, hasGif: true },
  { name: 'meme', vName: 'vmeme', description: 'Envia um meme aleatório divertido!', requiresTarget: false },
  { name: 'piada', vName: 'vpiada', description: 'Conta uma piada aleatória!', requiresTarget: false },
  { name: 'sorte', vName: 'vsorte', description: 'Mostra sua sorte do dia!', requiresTarget: false },
  { name: 'roleta', vName: 'vroleta', description: 'Gira a roleta da sorte do VØRTEX AI!', requiresTarget: false },
  { name: 'verdade', vName: 'vverdade', description: 'Sorteia uma pergunta de Verdade!', requiresTarget: false },
  { name: 'desafio', vName: 'vdesafio', description: 'Sorteia um Desafio divertido!', requiresTarget: false },
  { name: 'quiz', vName: 'vquiz', description: 'Inicia um quiz interativo valendo XP e moedas!', requiresTarget: false },
  { name: '8ball', vName: 'v8ball', description: 'Pergunte algo para a Bola 8 mágica!', requiresTarget: false, hasTextArg: true },
  { name: 'rank', vName: 'vrank', description: 'Mostra o rank, XP e nível de um membro!', requiresTarget: false, optionalTarget: true },
  { name: 'personalidade', vName: 'vpersonalidade', description: 'Mostra a leitura divertida de personalidade ou define o modo da IA!', requiresTarget: false, optionalTarget: true, hasTextArg: true },
]);

const BY_V_NAME = new Map(FUN_COMMAND_DEFS.map((d) => [d.vName, d]));

export function getFunDef(name) {
  const norm = stripAccents(name).toLowerCase();
  return FUN_COMMAND_DEFS.find((d) => d.name === norm || d.vName === norm) || null;
}

export function parseVCommand(content) {
  const raw = String(content || '').trim();
  if (!raw || raw.startsWith('/')) return null;

  const firstSpace = raw.search(/\s/);
  const triggerRaw = firstSpace === -1 ? raw : raw.slice(0, firstSpace);
  const argsText = firstSpace === -1 ? '' : raw.slice(firstSpace + 1).trim();
  const trigger = stripAccents(triggerRaw).toLowerCase();

  const def = BY_V_NAME.get(trigger);
  if (!def) return null;

  return {
    def,
    trigger,
    argsText,
  };
}

export async function resolveVTarget(message) {
  // 1) Explicit mention in the message (first mentioned user that isn't a raw reply duplicate unless intended)
  const mentionedUsers = message.mentions?.users ? [...message.mentions.users.values()] : [];
  if (mentionedUsers.length > 0) {
    return {
      target: mentionedUsers[0],
      secondTarget: mentionedUsers[1] || null,
      source: 'mention',
    };
  }

  // 2) Reply to another user's message
  if (message.reference?.messageId) {
    if (message.mentions?.repliedUser) {
      return {
        target: message.mentions.repliedUser,
        secondTarget: null,
        source: 'reply',
      };
    }
    try {
      const refMsg = await message.fetchReference();
      if (refMsg?.author) {
        return {
          target: refMsg.author,
          secondTarget: null,
          source: 'reply',
        };
      }
    } catch {
      // Reference deleted or inaccessible
    }
  }

  return { target: null, secondTarget: null, source: 'none' };
}

export function validateVTarget({ def, authorId, target }) {
  if (def.requiresTarget && !target) {
    return {
      ok: false,
      message: `⚠️ Para usar \`${def.vName}\`, mencione outro usuário (\`${def.vName} @usuario\`) ou **responda** à mensagem dele!`,
    };
  }
  if (def.disallowSelf && target && String(target.id) === String(authorId)) {
    return {
      ok: false,
      message: `😄 Você precisa mencionar **outra pessoa** para usar \`${def.vName}\`!`,
    };
  }
  return { ok: true };
}
