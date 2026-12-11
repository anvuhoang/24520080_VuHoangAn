import { existsSync } from 'node:fs';
import { join } from 'node:path';
import express from 'express';
import { createRateLimit } from './middleware/rateLimit.js';
import { createVerifyFirebaseToken } from './middleware/verifyFirebaseToken.js';
import { createMessagesRouter } from './routes/messages.js';
import { createRealtimeAuthRouter } from './routes/realtimeAuth.js';
import { ROOMS } from './rooms.js';

export function createApp({ verifyIdToken, authorizeChannel, rateLimit = createRateLimit(), webDir, trustProxy = 0 }) {
  const guard = createVerifyFirebaseToken(verifyIdToken);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
    next();
  });
  app.use(express.json({ limit: '8kb' }), express.urlencoded({ extended: false, limit: '8kb' }));

  app.get('/healthz', (_req, res) => res.json({ ok: true }));
  app.get('/api/rooms', (_req, res) => res.json(ROOMS));
  app.use('/api/rooms/:roomId/messages', guard, createMessagesRouter({ rateLimit }));
  app.use('/api/pusher/auth', guard, createRealtimeAuthRouter({ authorizeChannel }));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // in production the same service serves the built page: one origin, no CORS
  if (webDir && existsSync(join(webDir, 'index.html'))) {
    app.use(express.static(webDir));
    app.get('/', (_req, res) => res.sendFile(join(webDir, 'index.html')));
  }
  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

  app.use((error, _req, res, _next) => {
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) console.error(error);
    res.status(status).json({ error: status === 500 ? 'Internal server error' : 'Bad request' });
  });
  return app;
}
