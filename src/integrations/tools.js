import { env } from '../config/env.js';

export async function getWeather(city, { fetchImpl = fetch } = {}) {
  const query = String(city || '').trim();
  if (!query) throw new Error('Informe o nome de uma cidade.');

  const geoRes = await fetchImpl(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=pt&format=json`,
    { signal: AbortSignal.timeout(8_000) }
  );
  if (!geoRes.ok) throw new Error('Falha ao consultar serviço de geolocalização.');
  const geo = await geoRes.json();
  const place = geo?.results?.[0];
  if (!place) return null;

  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&timezone=auto`;
  const wRes = await fetchImpl(weatherUrl, { signal: AbortSignal.timeout(8_000) });
  if (!wRes.ok) throw new Error('Falha ao consultar previsão do tempo.');
  const wData = await wRes.json();
  const cur = wData.current || {};

  const codes = {
    0: 'Céu limpo ☀️',
    1: 'Predominantemente limpo 🌤️',
    2: 'Parcialmente nublado ⛅',
    3: 'Nublado ☁️',
    45: 'Neblina 🌫️',
    48: 'Nevoeiro com geada 🌫️',
    51: 'Garoa leve 🌦️',
    53: 'Garoa moderada 🌦️',
    61: 'Chuva fraca 🌧️',
    63: 'Chuva moderada 🌧️',
    65: 'Chuva forte ⛈️',
    71: 'Neve fraca ❄️',
    80: 'Pancadas de chuva 🌦️',
    95: 'Tempestade com raios ⛈️',
  };

  return {
    location: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
    temperatureC: cur.temperature_2m,
    feelsLikeC: cur.apparent_temperature,
    humidity: cur.relative_humidity_2m,
    windKmh: cur.wind_speed_10m,
    condition: codes[cur.weather_code] || `Código meteorológico ${cur.weather_code ?? '?'}`,
  };
}

export async function lookupGithubRepo(repoSlug, { repos = null, fetchImpl = fetch, envConfig = env } = {}) {
  const clean = String(repoSlug || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(clean)) {
    throw new Error('Use o formato `usuario/repositorio` (ex: `discordjs/discord.js`).');
  }

  const token = (await repos?.botConfig?.getIntegrationApiKey?.('github')) || envConfig.GITHUB_TOKEN;
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'VortexAI-DiscordBot/1.0',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetchImpl(`https://api.github.com/repos/${clean}`, {
    headers,
    signal: AbortSignal.timeout(8_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub API retornou HTTP ${res.status}.`);
  const data = await res.json();
  return {
    fullName: data.full_name,
    description: data.description || 'Sem descrição.',
    url: data.html_url,
    stars: data.stargazers_count ?? 0,
    forks: data.forks_count ?? 0,
    openIssues: data.open_issues_count ?? 0,
    language: data.language || 'Não especificada',
    license: data.license?.spdx_id || 'Não informada',
    updatedAt: data.pushed_at,
  };
}
