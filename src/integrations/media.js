import { env } from '../config/env.js';

const ACTION_MAP = {
  beijar: { otakugifs: 'kiss', nekos: 'kiss', query: 'anime kiss' },
  abracar: { otakugifs: 'hug', nekos: 'hug', query: 'anime hug' },
  tapa: { otakugifs: 'slap', nekos: 'slap', query: 'anime slap' },
  carinho: { otakugifs: 'pat', nekos: 'pat', query: 'anime head pat' },
  cafune: { otakugifs: 'pat', nekos: 'cuddle', query: 'anime cuddle pat' },
  dancar: { otakugifs: 'dance', nekos: 'dance', query: 'anime dance' },
  comemorar: { otakugifs: 'celebrate', nekos: 'happy', query: 'anime celebrate party' },
  cumprimentar: { otakugifs: 'wave', nekos: 'wave', query: 'anime wave hello' },
  ship: { otakugifs: 'love', nekos: 'hug', query: 'anime love heart' },
  casal: { otakugifs: 'cuddle', nekos: 'kiss', query: 'anime couple love' },
  amizade: { otakugifs: 'highfive', nekos: 'highfive', query: 'anime highfive friends' },
};

export async function fetchActionGif(action, { repos = null, fetchImpl = fetch, envConfig = env } = {}) {
  const mapping = ACTION_MAP[action] || { otakugifs: 'happy', nekos: 'smile', query: `anime ${action}` };

  // 1) Tenor official API if configured
  const tenorKey = (await repos?.botConfig?.getIntegrationApiKey?.('media_tenor')) || envConfig.TENOR_API_KEY;
  if (tenorKey) {
    try {
      const url = `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(
        mapping.query
      )}&key=${encodeURIComponent(tenorKey)}&limit=10&media_filter=gif`;
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(6_000) });
      if (res.ok) {
        const data = await res.json();
        const items = data.results || [];
        if (items.length > 0) {
          const pick = items[Math.floor(Math.random() * items.length)];
          const gifUrl = pick?.media_formats?.gif?.url;
          if (gifUrl) return { url: gifUrl, source: 'tenor' };
        }
      }
    } catch {
      // Fallback
    }
  }

  // 2) Giphy official API if configured
  const giphyKey = (await repos?.botConfig?.getIntegrationApiKey?.('media_giphy')) || envConfig.GIPHY_API_KEY;
  if (giphyKey) {
    try {
      const url = `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(
        giphyKey
      )}&q=${encodeURIComponent(mapping.query)}&limit=10&rating=pg-13`;
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(6_000) });
      if (res.ok) {
        const data = await res.json();
        const items = data.data || [];
        if (items.length > 0) {
          const pick = items[Math.floor(Math.random() * items.length)];
          const gifUrl = pick?.images?.original?.url;
          if (gifUrl) return { url: gifUrl, source: 'giphy' };
        }
      }
    } catch {
      // Fallback
    }
  }

  // 3) Free public anime GIF APIs (nekos.best -> api.otakugifs.xyz)
  try {
    const res = await fetchImpl(`https://nekos.best/api/v2/${mapping.nekos}`, {
      headers: { 'User-Agent': 'VortexAI-DiscordBot/1.0' },
      signal: AbortSignal.timeout(6_000),
    });
    if (res.ok) {
      const data = await res.json();
      const gifUrl = data?.results?.[0]?.url;
      if (gifUrl) return { url: gifUrl, source: 'nekos.best' };
    }
  } catch {
    // Fallback
  }

  try {
    const res = await fetchImpl(`https://api.otakugifs.xyz/gif?reaction=${mapping.otakugifs}`, {
      headers: { 'User-Agent': 'VortexAI-DiscordBot/1.0' },
      signal: AbortSignal.timeout(6_000),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.url) return { url: data.url, source: 'otakugifs' };
    }
  } catch {
    // No external GIF available
  }

  return { url: null, source: 'none' };
}

export async function fetchRandomMeme({ fetchImpl = fetch } = {}) {
  const subreddits = ['memes', 'wholesomememes', 'ProgrammerHumor', 'me_irl'];
  const sub = subreddits[Math.floor(Math.random() * subreddits.length)];
  try {
    const res = await fetchImpl(`https://meme-api.com/gimme/${sub}`, {
      headers: { 'User-Agent': 'VortexAI-DiscordBot/1.0' },
      signal: AbortSignal.timeout(6_000),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.url && !data.nsfw) {
        return {
          title: data.title || 'Meme',
          url: data.url,
          postLink: data.postLink || '',
          subreddit: data.subreddit || sub,
          source: 'meme-api',
        };
      }
    }
  } catch {
    // Return null so fun engine uses clean text meme fallback
  }
  return null;
}
