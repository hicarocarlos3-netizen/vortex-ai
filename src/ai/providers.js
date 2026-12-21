function normalizeBaseUrl(url, fallback) {
  return String(url || fallback).replace(/\/+$/, '');
}

function buildOpenAiContent(text, images = []) {
  if (!images || images.length === 0) return text;
  const parts = [{ type: 'text', text: text || 'Analise a(s) imagem(ns) enviada(s).' }];
  for (const img of images) {
    parts.push({
      type: 'image_url',
      image_url: {
        url: img.base64 ? `data:${img.mimeType};base64,${img.base64}` : img.url,
      },
    });
  }
  return parts;
}

export async function callOpenAICompatible({
  providerName = 'openai',
  baseUrl,
  apiKey,
  model,
  systemPrompt,
  messages,
  images = [],
  temperature = 0.75,
  maxTokens = 1200,
  timeoutMs = 30_000,
  fetchImpl = fetch,
}) {
  if (!apiKey && providerName !== 'compatible') {
    throw new Error(`Chave de API não configurada para ${providerName}.`);
  }
  if (!baseUrl) {
    throw new Error(`Base URL não configurada para ${providerName}.`);
  }
  if (!model) {
    throw new Error(`Modelo não configurado para ${providerName}.`);
  }

  const apiMessages = [];
  if (systemPrompt) {
    apiMessages.push({ role: 'system', content: systemPrompt });
  }
  messages.forEach((m, idx) => {
    const isLastUser = idx === messages.length - 1 && m.role === 'user';
    apiMessages.push({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: isLastUser ? buildOpenAiContent(m.content, images) : m.content,
    });
  });

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetchImpl(`${normalizeBaseUrl(baseUrl)}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: apiMessages,
      temperature,
      max_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${providerName} HTTP ${res.status}: ${body.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error(`${providerName} retornou uma resposta vazia.`);
  }
  return {
    provider: providerName,
    model: data.model || model,
    text,
    usage: data.usage || null,
  };
}

export async function callGemini({
  apiKey,
  model = 'gemini-2.0-flash',
  systemPrompt,
  messages,
  images = [],
  temperature = 0.75,
  maxTokens = 1200,
  timeoutMs = 30_000,
  fetchImpl = fetch,
}) {
  if (!apiKey) {
    throw new Error('Chave de API não configurada para gemini.');
  }

  const contents = messages.map((m, idx) => {
    const isLastUser = idx === messages.length - 1 && m.role === 'user';
    const parts = [{ text: m.content || 'Analise a imagem enviada.' }];
    if (isLastUser && images.length > 0) {
      for (const img of images) {
        if (img.base64) {
          parts.push({
            inlineData: {
              mimeType: img.mimeType || 'image/png',
              data: img.base64,
            },
          });
        }
      }
    }
    return {
      role: m.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });

  const payload = {
    contents,
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
    },
  };
  if (systemPrompt) {
    payload.systemInstruction = { parts: [{ text: systemPrompt }] };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`gemini HTTP ${res.status}: ${body.slice(0, 300)}`);
  }

  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts
    .map((p) => p.text || '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('gemini retornou uma resposta vazia.');
  }
  return {
    provider: 'gemini',
    model,
    text,
    usage: data.usageMetadata || null,
  };
}

export async function callAnthropic({
  apiKey,
  model = 'claude-3-5-haiku-latest',
  systemPrompt,
  messages,
  images = [],
  temperature = 0.75,
  maxTokens = 1200,
  timeoutMs = 30_000,
  fetchImpl = fetch,
}) {
  if (!apiKey) {
    throw new Error('Chave de API não configurada para anthropic.');
  }

  const anthropicMessages = messages.map((m, idx) => {
    const isLastUser = idx === messages.length - 1 && m.role === 'user';
    if (isLastUser && images.length > 0) {
      const content = [];
      for (const img of images) {
        if (img.base64) {
          content.push({
            type: 'image',
            source: {
              type: 'base64',
              media_type: img.mimeType || 'image/png',
              data: img.base64,
            },
          });
        }
      }
      content.push({ type: 'text', text: m.content || 'Analise a imagem enviada.' });
      return { role: 'user', content };
    }
    return {
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    };
  });

  const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      system: systemPrompt || undefined,
      messages: anthropicMessages,
      temperature,
      max_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`anthropic HTTP ${res.status}: ${body.slice(0, 300)}`);
  }

  const data = await res.json();
  const text = (data?.content || [])
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('\n')
    .trim();

  if (!text) {
    throw new Error('anthropic retornou uma resposta vazia.');
  }
  return {
    provider: 'anthropic',
    model: data.model || model,
    text,
    usage: data.usage || null,
  };
}
