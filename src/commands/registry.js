import { buildAdminCommands } from './admin/adminCommands.js';
import { buildAiCommands } from './ai/aiCommands.js';
import { buildCommunityCommands } from './community/communityCommands.js';
import { buildFunCommands } from './fun/funCommands.js';
import { buildModCommands } from './moderation/modCommands.js';
import { buildOwnerCommands } from './owner/ownerCommands.js';
import { buildTicketCommands } from './tickets/ticketCommands.js';

export function loadAllCommands() {
  const all = [
    ...buildAiCommands(),
    ...buildFunCommands(),
    ...buildCommunityCommands(),
    ...buildTicketCommands(),
    ...buildModCommands(),
    ...buildAdminCommands(),
    ...buildOwnerCommands(),
  ];

  const byName = new Map();
  for (const cmd of all) {
    const name = cmd.data.name;
    if (byName.has(name)) {
      throw new Error(`Comando Slash duplicado detectado: /${name}`);
    }
    byName.set(name, cmd);
  }
  return { list: all, byName };
}

export function serializeCommandsJson() {
  const { list } = loadAllCommands();
  return list.map((c) => c.data.toJSON());
}
