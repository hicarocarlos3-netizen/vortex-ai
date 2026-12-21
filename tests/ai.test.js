import test from 'node:test';
import assert from 'node:assert/strict';
import { AIEngine } from '../src/ai/engine.js';
import { buildSystemPrompt } from '../src/ai/prompts.js';
import { processAttachments } from '../src/ai/attachments.js';
import { createDatabase } from '../src/database/index.js';
import { createRepositories } from '../src/database/repositories/index.js';

test('buildSystemPrompt inclui idioma automático, anti-alucinação e regra financeira em ticket', () => {
  const prompt = buildSystemPrompt({
    personalityId: 'tecnico',
    mode: 'ticket',
    guildName: 'DevHub',
    ticketInfo: { id: 7, category: 'financeiro', subject: 'PIX', priority: 'alta' },
    faq: [{ q: 'Prazo?', a: 'Até 24h úteis.' }],
  });
  assert.ok(prompt.includes('mesmo idioma'));
  assert.ok(prompt.includes('NUNCA invente informações'));
  assert.ok(prompt.includes('NUNCA pode aprovar pagamentos'));
  assert.ok(prompt.includes('Até 24h úteis.'));
});

test('AIEngine executa fallback automático entre provedores oficiais e grava memória', async () => {
  const db = await createDatabase({ client: 'sqlite', sqlitePath: ':memory:' });
  const repos = createRepositories(db);

  const calls = [];
  const mockFetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('api.openai.com')) {
      return { ok: false, status: 503, text: async () => 'Service Unavailable' };
    }
    if (String(url).includes('generativelanguage.googleapis.com')) {
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'Resposta real via Gemini fallback!' }] } }],
        }),
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const engine = new AIEngine({
    repos,
    fetchImpl: mockFetch,
    envConfig: {
      AI_PRIMARY_PROVIDER: 'openai',
      AI_FALLBACK_PROVIDERS: ['gemini'],
      AI_TEMPERATURE: 0.5,
      AI_MAX_TOKENS: 500,
      AI_TIMEOUT_MS: 5000,
      OPENAI_API_KEY: 'sk-fake',
      OPENAI_MODEL: 'gpt-4o-mini',
      OPENAI_BASE_URL: 'https://api.openai.com/v1',
      GEMINI_API_KEY: 'gem-fake',
      GEMINI_MODEL: 'gemini-2.0-flash',
    },
  });

  const res = await engine.chat({
    guildId: 'g1',
    channelId: 'ch1',
    userId: 'u1',
    authorName: 'Gabriel',
    prompt: 'Explique promises em JS',
  });

  assert.equal(res.provider, 'gemini');
  assert.equal(res.text, 'Resposta real via Gemini fallback!');
  assert.equal(calls.length, 2);

  const saved = await repos.memory.getRecent('ch1', 10);
  assert.equal(saved.length, 2);
  assert.equal(saved[0].role, 'user');
  assert.equal(saved[1].role, 'assistant');

  await db.close();
});

test('processAttachments lê imagens em base64 e arquivos de código como texto', async () => {
  const mockFetch = async (url) => {
    if (String(url).endsWith('.png')) {
      return {
        ok: true,
        headers: { get: () => 'image/png' },
        arrayBuffer: async () => Buffer.from('FAKEPNG').buffer,
      };
    }
    return { ok: true, text: async () => 'console.log("olá")' };
  };

  const out = await processAttachments(
    [
      { name: 'foto.png', contentType: 'image/png', size: 100, url: 'https://cdn.test/foto.png' },
      { name: 'app.js', contentType: 'text/javascript', size: 100, url: 'https://cdn.test/app.js' },
      { name: 'bin.zip', contentType: 'application/zip', size: 100, url: 'https://cdn.test/bin.zip' },
    ],
    { fetchImpl: mockFetch }
  );

  assert.equal(out.images.length, 1);
  assert.equal(out.textBlocks.length, 1);
  assert.ok(out.textBlocks[0].includes('console.log'));
  assert.equal(out.warnings.length, 1);
});
