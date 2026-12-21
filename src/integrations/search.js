import { env } from '../config/env.js';

export async function searchWeb(query, { repos = null, fetchImpl = fetch, envConfig = env, maxResults = 5 } = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return { provider: 'none', results: [] };

  const tavilyKey = (await repos?.botConfig?.getIntegrationApiKey?.('search_tavily')) || envConfig.TAVILY_API_KEY;
  if (tavilyKey) {
    try {
      const res = await fetchImpl('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: tavilyKey, query: cleanQuery, max_results: maxResults }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const data = await res.json();
        return {
          provider: 'tavily',
          results: (data.results || []).slice(0, maxResults).map((r) => ({
            title: r.title || 'Resultado',
            url: r.url || '',
            snippet: String(r.content || '').slice(0, 350),
          })),
        };
      }
    } catch {
      // Fallback to next search provider
    }
  }

  const braveKey = (await repos?.botConfig?.getIntegrationApiKey?.('search_brave')) || envConfig.BRAVE_SEARCH_API_KEY;
  if (braveKey) {
    try {
      const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(cleanQuery)}&count=${maxResults}`;
      const res = await fetchImpl(url, {
        headers: { 'X-Subscription-Token': braveKey, Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const data = await res.json();
        return {
          provider: 'brave',
          results: (data.web?.results || []).slice(0, maxResults).map((r) => ({
            title: r.title || 'Resultado',
            url: r.url || '',
            snippet: String(r.description || '').slice(0, 350),
          })),
        };
      }
    } catch {
      // Fallback to next
    }
  }

  const serperKey = (await repos?.botConfig?.getIntegrationApiKey?.('search_serper')) || envConfig.SERPER_API_KEY;
  if (serperKey) {
    try {
      const res = await fetchImpl('https://google.serper.dev/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-KEY': serperKey },
        body: JSON.stringify({ q: cleanQuery, num: maxResults }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const data = await res.json();
        return {
          provider: 'serper',
          results: (data.organic || []).slice(0, maxResults).map((r) => ({
            title: r.title || 'Resultado',
            url: r.link || '',
            snippet: String(r.snippet || '').slice(0, 350),
          })),
        };
      }
    } catch {
      // Fallback to public APIs
    }
  }

  // Free public fallback: Wikipedia PT/EN + DuckDuckGo Instant Answer
  const results = [];
  try {
    const wikiUrl = `https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      cleanQuery
    )}&format=json&utf8=1&srlimit=${Math.min(maxResults, 3)}`;
    const res = await fetchImpl(wikiUrl, {
      headers: { 'User-Agent': 'VortexAI-DiscordBot/1.0' },
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) {
      const data = await res.json();
      for (const item of data.query?.search || []) {
        results.push({
          title: item.title,
          url: `https://pt.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
          snippet: String(item.snippet || '').replace(/<[^>]+>/g, '').slice(0, 300),
        });
      }
    }
  } catch {
    // Non-fatal
  }

  try {
    const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetchImpl(ddgUrl, { signal: AbortSignal.timeout(8_000) });
    if (res.ok) {
      const data = await res.json();
      if (data.AbstractText) {
        results.unshift({
          title: data.Heading || cleanQuery,
          url: data.AbstractURL || '',
          snippet: String(data.AbstractText).slice(0, 350),
        });
      }
    }
  } catch {
    // Non-fatal
  }

  return {
    provider: results.length > 0 ? 'wikipedia/duckduckgo' : 'none',
    results: results.slice(0, maxResults),
  };
}

export function formatSearchContext(searchResult) {
  if (!searchResult?.results?.length) return '';
  return searchResult.results
    .map((r, i) => `[${i + 1}] ${r.title}\nResumo: ${r.snippet}\nLink: ${r.url}`)
    .join('\n\n');
}
