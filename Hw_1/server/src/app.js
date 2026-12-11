import express from 'express';
import { CASE_FILE } from './data/case.js';
import { createRateLimit } from './middleware/rateLimit.js';
import { createVoter } from './middleware/voter.js';
import { createReelsRouter } from './routes/reels.js';

export function createApp({ voterSecret, trustProxy = false, signLimit = { limit: 30, windowMs: 60_000 } }) {
  const app = express();
  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.get('/api/v2/case', (_req, res) => res.json(CASE_FILE));
  // no express.json(): no route reads a body
  app.use('/api/v2/reels', createReelsRouter({ voter: createVoter(voterSecret), rateLimit: createRateLimit(signLimit) }));

  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

  app.use((error, _req, res, _next) => {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
