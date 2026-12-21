import { normalizeText } from '../../utils/text.js';

const FINANCIAL_KEYWORDS = [
  'pix',
  'pagamento',
  'paguei',
  'pago',
  'comprovante',
  'reembolso',
  'estorno',
  'cartao',
  'credito',
  'debito',
  'boleto',
  'fatura',
  'cobranca',
  'cobrar',
  'transferencia',
  'dinheiro',
  'valor',
  'comprar',
  'compra',
  'pedido',
  'aprovar pagamento',
  'liberar produto',
  'paypal',
  'mercado pago',
  'stripe',
  'assinatura',
  'vip pago',
  'refund',
  'chargeback',
  'payment',
  'invoice',
  'receipt',
];

const URGENT_KEYWORDS = [
  'urgente',
  'hackeado',
  'hacker',
  'roubo',
  'golpe',
  'scam',
  'vazamento',
  'denuncia',
  'banido injustamente',
  'raid',
  'ataque',
];

const TECHNICAL_KEYWORDS = [
  'erro',
  'bug',
  'nao funciona',
  'crash',
  'codigo',
  'login',
  'senha',
  'api',
  'servidor',
  'cargo',
  'permissao',
  'bot',
];

export function detectFinancialIntent(text) {
  const norm = normalizeText(text);
  const matched = FINANCIAL_KEYWORDS.filter((kw) => {
    const kwNorm = normalizeText(kw);
    if (kwNorm.includes(' ')) return norm.includes(kwNorm);
    const re = new RegExp(`\\b${kwNorm}\\b`, 'i');
    return re.test(norm);
  });
  return {
    isFinancial: matched.length > 0,
    matched,
  };
}

export function classifyTicketMessage(text, currentCategory = 'suporte') {
  const norm = normalizeText(text);
  const financial = detectFinancialIntent(text);
  if (financial.isFinancial) {
    return {
      category: 'financeiro',
      priority: 'alta',
      isFinancial: true,
      needsHuman: true,
      reason: 'Assunto financeiro detectado — requer validação humana obrigatória.',
    };
  }
  if (URGENT_KEYWORDS.some((kw) => norm.includes(kw))) {
    return {
      category: 'denuncia',
      priority: 'alta',
      isFinancial: false,
      needsHuman: true,
      reason: 'Possível questão urgente ou de segurança detectada.',
    };
  }
  if (/\b(parceria|divulgacao|afiliado|patrocinio)\b/i.test(norm)) {
    return {
      category: 'parcerias',
      priority: 'normal',
      isFinancial: false,
      needsHuman: true,
      reason: 'Proposta de parceria requer decisão da equipe.',
    };
  }
  if (TECHNICAL_KEYWORDS.some((kw) => norm.includes(kw))) {
    return {
      category: currentCategory === 'outro' ? 'suporte' : currentCategory,
      priority: 'normal',
      isFinancial: false,
      needsHuman: false,
      reason: 'Suporte técnico identificado.',
    };
  }
  return {
    category: currentCategory,
    priority: 'normal',
    isFinancial: false,
    needsHuman: false,
    reason: 'Atendimento geral.',
  };
}

export const FINANCIAL_SAFETY_NOTICE =
  '🔒 **Aviso de Segurança Financeira:** Por política do servidor, o VØRTEX AI **nunca aprova pagamentos, valida comprovantes ou autoriza reembolsos sozinho**. Este ticket foi marcado para revisão de um membro da equipe humana.';
