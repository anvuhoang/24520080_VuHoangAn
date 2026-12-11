// Exercise/Ex_1/src/app.ts — the Express 5 app. Every outside service is passed in, so the tests use a real MongoDB and fakes for the rest.
// Express 5 forwards a rejected promise from an async handler to the error handler: no try/catch boilerplate in the routes.
import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { ALLOWED_MIME_TYPES, EXTENSION_OF, MAX_UPLOAD_BYTES, SIGNED_URL_TTL_SECONDS, SignRequestSchema, sniffImageType, type AllowedMimeType } from '@lab6/contracts/media';
import { CreatePostSchema } from '@lab6/contracts/post';
import { currentUser, displayName, requireAuth, type VerifyIdToken } from './auth.ts';
import { DEV_CLIENT_ORIGIN } from './config.ts';
import { toPostDto, type PostModel } from './models.ts';
import { noopPublisher, POST_INSERTED, POSTS_CHANNEL, type Publisher } from './realtime.ts';
import type { Storage } from './storage.ts';

export interface AppDeps {
  Post: PostModel;
  verifyIdToken: VerifyIdToken;
  storage: Storage | undefined;
  publisher?: Publisher;
  clientOrigin?: string;
  log?: (message: string) => void;
}

const issuesOf = (error: z.ZodError) => error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));

const PageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  before: z.iso.datetime({ offset: true }).optional(),
});

export function createApp({ Post, verifyIdToken, storage, publisher = noopPublisher, clientOrigin = DEV_CLIENT_ORIGIN, log = () => {} }: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-site' });
    next();
  });
  app.use(cors({ origin: clientOrigin, allowedHeaders: ['Authorization', 'Content-Type'], methods: ['GET', 'POST'] }));
  app.use(express.json({ limit: '16kb' }));

  const auth = requireAuth(verifyIdToken);

  // ---- Sprint 2: signed direct upload. The file never passes through this server.
  app.post('/api/v2/media/sign', auth, async (req, res) => {
    if (!storage) return res.status(503).json({ error: 'Media storage is not configured on this server.' });
    const parsed = SignRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid upload request.', issues: issuesOf(parsed.error) });
    const { mimeType, size } = parsed.data;
    const user = currentUser(res);
    // a random name: two uploads in the same millisecond (Date.now) can never overwrite each other
    const key = `evidence/${user.uid}/${randomUUID()}.${EXTENSION_OF[mimeType]}`;
    const signed = await storage.signPut({ key, contentType: mimeType, contentLength: size, expiresIn: SIGNED_URL_TTL_SECONDS });
    res.json({ ...signed, key, expiresIn: SIGNED_URL_TTL_SECONDS });
  });

  // ---- Posts
  app.get('/api/v2/posts', async (req, res) => {
    const parsed = PageQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid page request.', issues: issuesOf(parsed.error) });
    const { limit, before } = parsed.data;
    const filter = before ? { createdAt: { $lt: new Date(before) } } : {};
    const docs = await Post.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit).lean().exec();
    res.json(docs.map(toPostDto));
  });

  app.post('/api/v2/posts', auth, async (req, res) => {
    const parsed = CreatePostSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid post.', issues: issuesOf(parsed.error) });
    if (!storage) return res.status(503).json({ error: 'Media storage is not configured on this server.' });
    const user = currentUser(res);
    const { caption, mediaUrl } = parsed.data;
    // Only a file this user uploaded through a signed URL: not a link to anywhere, not another user's upload.
    const ownPrefix = `${storage.publicBaseUrl}/evidence/${user.uid}/`;
    if (!mediaUrl.startsWith(ownPrefix) || mediaUrl.slice(ownPrefix.length).includes('/')) {
      return res.status(400).json({ error: 'mediaUrl must be one of your own uploads.' });
    }
    const key = mediaUrl.slice(storage.publicBaseUrl.length + 1);
    if (!(await storage.exists(key))) return res.status(400).json({ error: 'The upload has not finished, or it failed.' });

    const created = await Post.create({ authorUid: user.uid, username: displayName(user), caption, mediaUrl });
    const dto = toPostDto(created.toObject());
    try {
      await publisher.publish(POSTS_CHANNEL, POST_INSERTED, dto);
    } catch (error) {
      log(`[realtime] publish failed: ${(error as Error).message}`);
    }
    res.status(201).json(dto);
  });

  // ---- Exercise 1.2: a small avatar proxied in memory by Multer (>= 2.3.0), with a size limit and a magic-byte check.
  const avatarUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0, parts: 1, headerPairs: 50 },
    // synchronous first gate on the declared type; the bytes are checked after, because the declaration can lie
    fileFilter: (_req, file, accept) => accept(null, (ALLOWED_MIME_TYPES as readonly string[]).includes(file.mimetype)),
  }).single('avatar');

  app.post('/api/v2/avatar', auth, avatarUpload, async (req, res) => {
    if (!storage) return res.status(503).json({ error: 'Media storage is not configured on this server.' });
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'Send one image in the "avatar" field (JPEG, PNG or WebP, at most 5 MB).' });
    const sniffed = sniffImageType(file.buffer.subarray(0, 12));
    if (sniffed === null || sniffed !== (file.mimetype as AllowedMimeType)) {
      return res.status(400).json({ error: 'The file is not the image it claims to be.' });
    }
    const user = currentUser(res);
    const avatarUrl = await storage.putObject({ key: `avatars/${user.uid}.${EXTENSION_OF[sniffed]}`, body: file.buffer, contentType: sniffed });
    res.status(201).json({ avatarUrl });
  });

  app.use((_req, res) => res.status(404).json({ error: 'Not found.' }));

  // One error handler. It never sends a stack trace or a message from the database or a library.
  // Express recognizes an error handler by its four parameters, so _next stays
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const err = error as { type?: string; code?: string; name?: string };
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
