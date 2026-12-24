// apps/api/src/app.ts — the Express 5 app. Every outside service is passed in, so the tests use a real MongoDB and fakes for the rest.
// Express 5 forwards a rejected promise from an async handler to the error handler: no try/catch boilerplate in the routes.
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth, type VerifyIdToken } from './auth.ts';
import type { Media } from './cloudinary.ts';
import { DEV_CLIENT_ORIGIN } from './config.ts';
import { isDuplicateKey, issuesOf } from './http.ts';
import type { Models } from './models.ts';
import { dossierRoutes } from './routes/dossiers.ts';
import { mediaRoutes } from './routes/media.ts';
import { postRoutes } from './routes/posts.ts';
import { reelRoutes } from './routes/reels.ts';
import { trackerRoutes } from './routes/tracker.ts';
import { securityHeaders } from './security.ts';

export interface AppDeps {
  models: Models;
  verifyIdToken: VerifyIdToken;
  media: Media | undefined;
  adminUids?: readonly string[];
  clientOrigin?: string;
  // the built web app, when this server delivers it
  webDist?: string | undefined;
  production?: boolean;
  cspConnectExtra?: readonly string[];
  log?: (message: string) => void;
}

export function createApp({ models, verifyIdToken, media, adminUids = [], clientOrigin = DEV_CLIENT_ORIGIN, webDist, production = false, cspConnectExtra = [], log = () => {} }: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders({ production, connectExtra: cspConnectExtra }));
  // a granular allow-list: one browser origin, the two headers and the methods the API really uses
  app.use(cors({ origin: clientOrigin, allowedHeaders: ['Authorization', 'Content-Type'], methods: ['GET', 'POST'] }));
  app.use(express.json({ limit: '32kb' }));

  const auth = requireAuth(verifyIdToken);
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use(mediaRoutes(media, auth));
  app.use(postRoutes(models, media, auth, log));
  app.use(reelRoutes(models, media, auth, log));
  app.use(dossierRoutes(models, auth, adminUids));
  app.use(trackerRoutes(models, auth, adminUids));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));
  if (webDist) {
    // hashed assets never change; the page and llms.txt are revalidated
    app.use('/assets', express.static(`${webDist}/assets`, { immutable: true, maxAge: '1y' }));
    app.use(express.static(webDist, { index: false, maxAge: 0 }));
    // client-side routes (/dossier/:id …) get the page; a missing file with an extension is a real 404
    app.get(/^\/(?!.*\.[A-Za-z0-9]+$).*/, (_req, res) => res.sendFile('index.html', { root: webDist }));
  }
  app.use((_req, res) => res.status(404).json({ error: 'Not found.' }));

  // One error handler. It never sends a stack trace or a message from the database or a library.
  // Express recognizes an error handler by its four parameters, so _next stays
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const err = error as { type?: string };
    if (isDuplicateKey(error)) return res.status(409).json({ error: 'This has already been published.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large.' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Body is not valid JSON.' });
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'The file is larger than 5 MB.' });
      return res.status(400).json({ error: 'Send one image in the "avatar" field (JPEG, PNG or WebP, at most 5 MB).' });
    }
    if (error instanceof z.ZodError) return res.status(400).json({ error: 'Invalid request.', issues: issuesOf(error) });
    log(`[api] unexpected error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}
