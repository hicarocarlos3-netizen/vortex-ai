import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAllCommands, serializeCommandsJson } from '../src/commands/registry.js';
import { FUN_COMMAND_DEFS } from '../src/systems/fun/vParser.js';

test('Todos os comandos Slash serializam validamente para a API do Discord', () => {
  const { list, byName } = loadAllCommands();
  const json = serializeCommandsJson();

  assert.equal(list.length, json.length);
  assert.ok(json.length <= 100, `Excedeu limite de 100 comandos do Discord: ${json.length}`);
  assert.ok(json.length >= 40, `Esperado ao menos 40 comandos registrados, obtido: ${json.length}`);

  // All 21 requested fun commands exist as Slash commands
  for (const def of FUN_COMMAND_DEFS) {
    assert.ok(byName.has(def.name), `Comando Slash ausente: /${def.name}`);
  }

  // Required core commands exist
  for (const name of ['ia', 'memoria', 'resumir', 'traduzir', 'pesquisar', 'codigo', 'clima', 'github', 'perfil', 'ranking', 'rep', 'saldo', 'diario', 'pagar', 'loja', 'comprar', 'enquete', 'jogo', 'conquistas', 'ticket', 'mod', 'painel', 'ajuda', 'status', 'dono']) {
    assert.ok(byName.has(name), `Comando essencial ausente: /${name}`);
  }
});
