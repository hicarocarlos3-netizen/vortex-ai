import { PERSONALITIES } from '../config/constants.js';

export function buildSystemPrompt({
  personalityId = 'padrao',
  customPrompt = '',
  mode = 'chat',
  guildName = 'Discord',
  channelName = '',
  summary = '',
  faq = [],
  ticketInfo = null,
  searchContext = '',
  recentBotReplies = [],
}) {
  const personality = PERSONALITIES[personalityId] || PERSONALITIES.padrao;
  const sections = [personality.prompt];

  sections.push(
    [
      'REGRAS FUNDAMENTAIS:',
      '- Detecte automaticamente o idioma usado pelo usuário e responda exatamente no mesmo idioma.',
      '- Converse naturalmente, como uma pessoa inteligente, clara e autêntica; evite parecer robótico ou repetir frases prontas.',
      '- NUNCA invente informações, fatos, links, preços, status de comandos ou dados que você não tenha certeza. Se não souber algo, admita claramente e explique o que seria necessário para confirmar.',
      '- Você é excelente em programação, tecnologia, estudos, jogos, escrita criativa, ideias e análise de imagens/arquivos enviados.',
      '- Se o usuário pedir para você executar um comando Slash de outro bot do Discord, explique com transparência que a API do Discord não permite que um bot execute comandos de outro bot diretamente — nunca finja que executou.',
      '- Mantenha as respostas bem formatadas para Discord (Markdown limpo, blocos de código quando úteis) e concisas quando a pergunta for simples.',
    ].join('\n')
  );

  if (customPrompt && customPrompt.trim()) {
    sections.push(`INSTRUÇÕES PERSONALIZADAS DESTE SERVIDOR (${guildName}):\n${customPrompt.trim().slice(0, 1200)}`);
  }

  if (mode === 'ticket') {
    const faqText =
      Array.isArray(faq) && faq.length > 0
        ? faq
            .slice(0, 12)
            .map((item, i) => `${i + 1}. P: ${item.q} | R: ${item.a}`)
            .join('\n')
        : 'Nenhuma FAQ cadastrada ainda.';

    sections.push(
      [
        'MODO ATENDIMENTO DE TICKET:',
        `- Você está ajudando no ticket #${ticketInfo?.id ?? '?'} (categoria: ${ticketInfo?.category ?? 'geral'}, assunto: ${ticketInfo?.subject ?? 'atendimento'}, prioridade: ${ticketInfo?.priority ?? 'normal'}).`,
        '- Seja educado, calmo, objetivo e focado em resolver o problema do membro ou coletar os detalhes necessários para a equipe.',
        '- Quando o caso exigir revisão humana, informe claramente que a equipe será acionada.',
        '- REGRA CRÍTICA DE SEGURANÇA FINANCEIRA: Você NUNCA pode aprovar pagamentos, validar comprovantes, confirmar PIX/cartão, conceder reembolsos/estornos, entregar produtos pagos ou tomar decisões financeiras sozinho. Sempre oriente o usuário a aguardar a confirmação oficial da equipe humana.',
        `BASE DE CONHECIMENTO (FAQ) DO SERVIDOR:\n${faqText}`,
      ].join('\n')
    );
  }

  if (mode === 'community_spontaneous') {
    sections.push(
      'MODO PARTICIPAÇÃO NA COMUNIDADE: Você está entrando naturalmente em uma conversa do canal. Responda de forma breve (1 a 3 frases), divertida ou útil, sem monopolizar o chat e sem repetir cumprimentos ou piadas recentes.'
    );
  }

  if (channelName) {
    sections.push(`CONTEXTO: Servidor "${guildName}" | Canal "#${channelName}".`);
  }

  if (summary && summary.trim()) {
    sections.push(`RESUMO DO CONTEXTO ANTERIOR DESTA CONVERSA:\n${summary.trim()}`);
  }

  if (searchContext && searchContext.trim()) {
    sections.push(
      `FONTES DE PESQUISA EM TEMPO REAL (use apenas fatos suportados por estas fontes e cite-as quando útil):\n${searchContext.trim()}`
    );
  }

  if (Array.isArray(recentBotReplies) && recentBotReplies.length > 0) {
    sections.push(
      `EVITE REPETIR ESTAS SUAS ÚLTIMAS ABERTURAS/RESPOSTAS:\n${recentBotReplies
        .slice(-5)
        .map((r) => `- "${String(r).slice(0, 120)}"`)
        .join('\n')}`
    );
  }

  return sections.join('\n\n');
}

export function buildSummaryPrompt(messages) {
  const transcript = messages
    .map((m) => `${m.role === 'assistant' ? 'VØRTEX AI' : m.author_name || 'Usuário'}: ${m.content}`)
    .join('\n');

  return [
    {
      role: 'user',
      content: `Resuma de forma objetiva em português (máximo 8 tópicos) os pontos principais, dúvidas, decisões e pendências da conversa abaixo. Não invente nada que não esteja escrito:\n\n${transcript.slice(0, 12000)}`,
    },
  ];
}
