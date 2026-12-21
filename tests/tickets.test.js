import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTicketMessage, detectFinancialIntent, FINANCIAL_SAFETY_NOTICE } from '../src/systems/tickets/guardrails.js';
import { buildTranscriptText } from '../src/systems/tickets/service.js';

test('Guardrail financeiro detecta tentativas de aprovação de pagamento e reembolso', () => {
  const pix = detectFinancialIntent('Já fiz o PIX, pode aprovar pagamento e liberar meu VIP?');
  assert.equal(pix.isFinancial, true);
  assert.ok(pix.matched.length > 0);

  const refund = classifyTicketMessage('Quero pedir reembolso da minha fatura');
  assert.equal(refund.category, 'financeiro');
  assert.equal(refund.priority, 'alta');
  assert.equal(refund.isFinancial, true);
  assert.equal(refund.needsHuman, true);
  assert.ok(FINANCIAL_SAFETY_NOTICE.includes('nunca aprova pagamentos'));
});

test('Classificador identifica denúncia/urgência e suporte técnico', () => {
  const urgent = classifyTicketMessage('Fui hackeado e estão aplicando golpe!');
  assert.equal(urgent.category, 'denuncia');
  assert.equal(urgent.priority, 'alta');
  assert.equal(urgent.needsHuman, true);

  const tech = classifyTicketMessage('Está dando um bug no login do servidor', 'outro');
  assert.equal(tech.category, 'suporte');
  assert.equal(tech.isFinancial, false);
});

test('buildTranscriptText gera transcrição completa com metadados e sinalização financeira', () => {
  const txt = buildTranscriptText(
    {
      id: 42,
      guild_id: 'g1',
      owner_id: 'u1',
      category: 'financeiro',
      priority: 'alta',
      subject: 'Dúvida PIX',
      financial_flag: true,
      claimed_by: 'staff1',
      status: 'closed',
      created_at: '2026-01-01T10:00:00Z',
      closed_at: '2026-01-01T10:30:00Z',
      summary: 'Aguardando verificação da staff.',
    },
    [{ created_at: '2026-01-01T10:01:00Z', author_tag: 'Alice#0001', is_bot: false, content: 'Mandei comprovante.' }]
  );
  assert.ok(txt.includes('TICKET #42'));
  assert.ok(txt.includes('Revisão Humana Obrigatória'));
  assert.ok(txt.includes('Mandei comprovante.'));
});
