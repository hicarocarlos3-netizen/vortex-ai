import { registerAuditEvents } from './audit.js';
import { registerInteractionEvent } from './interactionCreate.js';
import { registerMessageEvent } from './messageCreate.js';
import { registerReadyEvent } from './ready.js';

export function registerAllEvents(client, ctx) {
  registerReadyEvent(client, ctx);
  registerInteractionEvent(client, ctx);
  registerMessageEvent(client, ctx);
  registerAuditEvents(client, ctx);
}
