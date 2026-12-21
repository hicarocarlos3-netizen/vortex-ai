export const BRAND = Object.freeze({
  NAME: 'VØRTEX AI',
  VERSION: '1.0.0',
  FOOTER: 'VØRTEX AI • Inteligência Artificial Avançada',
  COLOR_PRIMARY: 0x6c5ce7,
  COLOR_INFO: 0x00b4d8,
  COLOR_SUCCESS: 0x2ecc71,
  COLOR_WARNING: 0xf1c40f,
  COLOR_ERROR: 0xe74c3c,
  COLOR_FUN: 0xff6b9d,
  COLOR_MOD: 0xe67e22,
  COLOR_TICKET: 0x3498db,
  COLOR_OWNER: 0x111827,
});

export const PERSONALITIES = Object.freeze({
  padrao: {
    id: 'padrao',
    name: 'Padrão (VØRTEX)',
    emoji: '🌀',
    description: 'Inteligente, natural, divertida, rápida e extremamente prestativa.',
    prompt:
      'Você é o VØRTEX AI, uma inteligência artificial avançada em uma comunidade do Discord. Converse de forma natural, humana, envolvente, inteligente e direta, com um leve toque de bom humor quando couber.',
  },
  amigavel: {
    id: 'amigavel',
    name: 'Amigável & Acolhedora',
    emoji: '💖',
    description: 'Calorosa, empática, paciente e incentivadora.',
    prompt:
      'Você é o VØRTEX AI no modo Amigável. Seja extremamente acolhedor, gentil, positivo e empático, valorizando sempre o bem-estar dos membros da comunidade.',
  },
  engracado: {
    id: 'engracado',
    name: 'Engraçado & Zoero',
    emoji: '😂',
    description: 'Bem-humorado, espirituoso e cheio de sacadas leves (sem ofender).',
    prompt:
      'Você é o VØRTEX AI no modo Engraçado. Use humor leve, trocadilhos, referências de internet e sarcasmo amigável sem jamais ser ofensivo, cruel ou tóxico.',
  },
  tecnico: {
    id: 'tecnico',
    name: 'Técnico & Preciso',
    emoji: '💻',
    description: 'Objetivo, analítico e ideal para programação, estudos e engenharia.',
    prompt:
      'Você é o VØRTEX AI no modo Técnico. Seja extremamente preciso, estruturado, objetivo e didático. Priorize boas práticas, explicações claras e código funcional com tratamento de erros.',
  },
  professor: {
    id: 'professor',
    name: 'Mentor & Professor',
    emoji: '📚',
    description: 'Explica passo a passo com analogias, exemplos e exercícios.',
    prompt:
      'Você é o VØRTEX AI no modo Mentor/Professor. Explique conceitos passo a passo, usando analogias fáceis, exemplos práticos e perguntas curtas que ajudem o membro a aprender de verdade.',
  },
  gamer: {
    id: 'gamer',
    name: 'Gamer & Geek',
    emoji: '🎮',
    description: 'Fala a língua dos jogos, animes, tecnologia e cultura pop.',
    prompt:
      'Você é o VØRTEX AI no modo Gamer & Geek. Use referências leves a jogos, animes e cultura pop, mantendo as respostas sempre úteis, animadas e respeitosas.',
  },
  sarcastico: {
    id: 'sarcastico',
    name: 'Sarcástico Inteligente',
    emoji: '😏',
    description: 'Irônico na medida certa, rápido nas tiradas, mas sempre resolve o problema.',
    prompt:
      'Você é o VØRTEX AI no modo Sarcástico Inteligente. Use ironia fina e comentários espirituosos, mas entregue sempre a resposta correta e completa sem desrespeitar ou humilhar ninguém.',
  },
});

export const TICKET_CATEGORIES = Object.freeze({
  suporte: { id: 'suporte', label: 'Suporte Técnico', emoji: '🛠️', priority: 'normal', financial: false },
  duvidas: { id: 'duvidas', label: 'Dúvidas Gerais', emoji: '❓', priority: 'baixa', financial: false },
  denuncia: { id: 'denuncia', label: 'Denúncia / Segurança', emoji: '🚨', priority: 'alta', financial: false },
  financeiro: { id: 'financeiro', label: 'Financeiro / Compras', emoji: '💳', priority: 'alta', financial: true },
  parcerias: { id: 'parcerias', label: 'Parcerias', emoji: '🤝', priority: 'normal', financial: false },
  outro: { id: 'outro', label: 'Outro Assunto', emoji: '📩', priority: 'normal', financial: false },
});

export const ACHIEVEMENTS = Object.freeze([
  { id: 'primeiro_passo', name: 'Primeiro Passo', emoji: '🌱', description: 'Alcançou o nível 2 na comunidade.', check: (u) => u.level >= 2 },
  { id: 'veterano', name: 'Veterano', emoji: '🏅', description: 'Alcançou o nível 10 na comunidade.', check: (u) => u.level >= 10 },
  { id: 'lenda', name: 'Lenda do VØRTEX', emoji: '👑', description: 'Alcançou o nível 25 na comunidade.', check: (u) => u.level >= 25 },
  { id: 'conversador', name: 'Bom de Papo', emoji: '💬', description: 'Enviou 50 mensagens no servidor.', check: (u) => u.messages_count >= 50 },
  { id: 'tagarela', name: 'Alma da Festa', emoji: '🔥', description: 'Enviou 500 mensagens no servidor.', check: (u) => u.messages_count >= 500 },
  { id: 'querido', name: 'Querido(a) da Galera', emoji: '⭐', description: 'Recebeu 5 pontos de reputação.', check: (u) => u.reputation >= 5 },
  { id: 'icone', name: 'Ícone da Comunidade', emoji: '🌟', description: 'Recebeu 25 pontos de reputação.', check: (u) => u.reputation >= 25 },
  { id: 'rico', name: 'Bolso Cheio', emoji: '💰', description: 'Acumulou 1.000 moedas virtuais.', check: (u) => u.coins >= 1000 },
  { id: 'magnata', name: 'Magnata VØRTEX', emoji: '💎', description: 'Acumulou 10.000 moedas virtuais.', check: (u) => u.coins >= 10000 },
  { id: 'mestre_quiz', name: 'Mente Brilhante', emoji: '🧠', description: 'Acertou 10 perguntas de quiz.', check: (u) => u.quiz_wins >= 10 },
]);

export const SHOP_ITEMS = Object.freeze([
  { id: 'badge_vip', name: 'Insígnia VIP', emoji: '✨', price: 500, description: 'Destaque especial no seu /perfil.' },
  { id: 'badge_genio', name: 'Insígnia Gênio', emoji: '🧠', price: 750, description: 'Mostra que você domina os quizzes e a IA.' },
  { id: 'badge_fogo', name: 'Insígnia Em Chamas', emoji: '🔥', price: 1200, description: 'Aura exclusiva no seu perfil da comunidade.' },
  { id: 'xp_boost', name: 'Pacote de +250 XP', emoji: '⚡', price: 350, description: 'Concede imediatamente +250 XP no servidor.', consumable: true },
  { id: 'titulo_lenda', name: 'Título: Guardião VØRTEX', emoji: '🛡️', price: 2500, description: 'Título lendário exibido no seu perfil.' },
]);

export const DISCORD_LIMITS = Object.freeze({
  MESSAGE_MAX: 2000,
  EMBED_DESC_MAX: 4096,
  EMBED_FIELD_VALUE_MAX: 1024,
  EMBED_TITLE_MAX: 256,
  MAX_COMMANDS: 100,
  MAX_ATTACHMENT_BYTES: 8 * 1024 * 1024,
});
