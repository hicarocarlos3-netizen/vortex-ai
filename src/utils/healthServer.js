import http from 'node:http';
import { env } from '../config/env.js';
import { BRAND } from '../config/constants.js';

export function startHealthServer({ client, db, analytics, log }) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (url.pathname === '/health' || url.pathname === '/') {
      const dbOk = db ? await db.ping().catch(() => false) : false;
      const discordReady = Boolean(client?.isReady?.());
      const status = dbOk && (discordReady || env.NODE_ENV === 'test') ? 200 : 503;

      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          service: BRAND.NAME,
          version: BRAND.VERSION,
          status: status === 200 ? 'ok' : 'degraded',
          discord: discordReady ? 'connected' : 'disconnected',
          pingMs: client?.ws?.ping ?? null,
          database: dbOk ? 'ok' : 'error',
          uptimeSec: Math.floor(process.uptime()),
          guilds: client?.guilds?.cache?.size ?? 0,
          timestamp: new Date().toISOString(),
        })
      );
      return;
    }

    if (url.pathname === '/metrics') {
      if (env.METRICS_TOKEN) {
        const auth = req.headers.authorization || '';
        if (auth !== `Bearer ${env.METRICS_TOKEN}`) {
          res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Unauthorized' }));
          return;
        }
      }
      const stats = analytics ? await analytics.getGlobalStats().catch(() => ({})) : {};
      const mem = process.memoryUsage();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          service: BRAND.NAME,
          version: BRAND.VERSION,
          uptimeSec: Math.floor(process.uptime()),
          memoryMB: {
            rss: Math.round(mem.rss / 1024 / 1024),
            heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
            heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
          },
          guilds: client?.guilds?.cache?.size ?? 0,
          stats,
        })
      );
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });

  server.listen(env.HEALTH_PORT, env.HEALTH_HOST, () => {
    log?.info(`Servidor HTTP de saúde ativo em http://${env.HEALTH_HOST}:${env.HEALTH_PORT}/health`);
  });

  return server;
}
