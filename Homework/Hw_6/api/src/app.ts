// Homework/Hw_6/api/src/app.ts — Express 5: async-safe handlers, one error handler, nothing from a library shown to the client.
import { timingSafeEqual } from 'node:crypto';
import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ReactionInputSchema, MatchInputSchema } from '@hw6/contracts/football';
import type { Store } from './store.ts';

export interface AppOptions {
  store: Store;
  adminToken?: string | undefined;
  webDist?: string | undefined;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const sameToken = (given: string, expected: string) => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

export function createApp({ store, adminToken, webDist }: AppOptions) {
  const app = express();
  app.disable('x-powered-by');
  // the event stream must not be buffered by the compressor
  app.use(compression({ filter: (req, res) => req.path !== '/api/stream' && compression.filter(req, res) }));
  app.use(express.json({ limit: '10kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/state', (_req, res) => {
    res.json(store.state());
  });

  // Server-Sent Events: the full (small) state on connect and after every change. EventSource reconnects by itself.
  app.get('/api/stream', (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    const send = (state: unknown) => res.write(`data: ${JSON.stringify(state)}\n\n`);
    send(store.state());
    const unsubscribe = store.subscribe(send);
    const beat = setInterval(() => res.write(': keep-alive\n\n'), 25_000);
    req.on('close', () => {
      clearInterval(beat);
      unsubscribe();
    });
  });

  app.post('/api/matches', (req, res) => {
    if (!adminToken) throw new HttpError(503, 'Recording results is switched off.');
    const header = req.get('authorization') ?? '';
    if (!header.startsWith('Bearer ') || !sameToken(header.slice(7), adminToken)) throw new HttpError(401, 'A valid token is required.');
    const input = MatchInputSchema.parse(req.body);
    let match;
    try {
      match = store.addMatch(input);
    } catch (error) {
      if (error instanceof RangeError) throw new HttpError(400, 'The opponent is not in the league.');
      throw error;
    }
    res.status(201).json(match);
  });

  app.post('/api/reactions', (req, res) => {
    const input = ReactionInputSchema.parse(req.body);
    const reaction = store.addReaction(input);
    if (!reaction) throw new HttpError(404, 'There is no such match.');
    res.status(201).json(reaction);
  });

  app.all('/api/{*rest}', () => {
    throw new HttpError(404, 'Not found.');
  });

  if (webDist) {
    app.use(express.static(webDist, { index: 'index.html', maxAge: '1h' }));
  }

  // the one error handler: validation, known failures, everything else is a 500 without details
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof HttpError) return void res.status(error.status).json({ error: error.message });
    if (error instanceof Error && error.name === 'ZodError') return void res.status(400).json({ error: 'The request is not valid.' });
    if (typeof error === 'object' && error !== null && 'type' in error && (error as { type: unknown }).type === 'entity.parse.failed') return void res.status(400).json({ error: 'The request is not valid JSON.' });
    if (typeof error === 'object' && error !== null && 'type' in error && (error as { type: unknown }).type === 'entity.too.large') return void res.status(413).json({ error: 'The request is too large.' });
    res.status(500).json({ error: 'Something went wrong.' });
  });

  return app;
}
