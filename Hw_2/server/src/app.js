import express from 'express';
import { CHAT, REELS } from './data.js';

// Slide 31: read access is limited to 100 requests per minute and address.
export function createRateLimit({ limit = 100, windowMs = 60_000, now = Date.now } = {}) {
  const windows = new Map();
  return function rateLimit(req, res, next) {
    const time = now();
    let window = windows.get(req.ip);
    if (!window || time >= window.resetAt) {
      for (const [ip, value] of windows) if (time >= value.resetAt) windows.delete(ip);
      window = { count: 0, resetAt: time + windowMs };
      windows.set(req.ip, window);
    }
    window.count += 1;
    if (window.count > limit) {
      res.set('Retry-After', String(Math.ceil((window.resetAt - time) / 1000)));
      return res.status(429).json({ error: 'Rate limit reached. Try again later.' });
    }
    return next();
  };
}

// Read-only on purpose: there is no route that changes anything, so no agent can change anything here.
export function createApp({ rateLimit = createRateLimit() } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use('/api/v2', rateLimit);

  const find = (req, res) => {
    const reel = REELS.find((entry) => entry.id === req.params.id);
    if (!reel) res.status(404).json({ error: 'Reel not found' });
    return reel;
  };

  app.get('/api/v2/reels', (_req, res) => res.json(REELS.map(({ banLog, ...reel }) => reel)));
  app.get('/api/v2/reels/:id/telemetry', (req, res) => {
    const reel = find(req, res);
    if (reel) res.json({ reelId: reel.id, ...reel.telemetry });
  });
  app.get('/api/v2/reels/:id/ban-log', (req, res) => {
    const reel = find(req, res);
    if (reel) res.json({ reelId: reel.id, recordedAt: reel.recordedAt, ...reel.banLog });
  });
  app.get('/api/v2/chat', (_req, res) => res.json(CHAT));

  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  });
  return app;
}
