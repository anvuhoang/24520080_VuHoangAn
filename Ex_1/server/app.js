// server/app.js
import express from 'express';
import cors from 'cors';
import { createReelsRouter } from './routes/reels.js';
import { createMessagesRouter } from './routes/messages.js';
import { createVerifyFirebaseToken } from './middleware/verifyFirebaseToken.js';

export function createApp({
  clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  verifyIdToken,
  pusher
} = {}) {
  const app = express();
  app.disable('x-powered-by');

  app.use(cors({ origin: clientOrigin, optionsSuccessStatus: 200 }));
  app.use(express.json({ limit: '16kb' }));

  const verifyAuth = createVerifyFirebaseToken(verifyIdToken);

  app.use('/api/v2/reels', createReelsRouter());
  app.use('/api/v2/rooms', createMessagesRouter({ verifyAuth, pusher }));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use((err, _req, res, _next) => {
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Payload too large' });
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
