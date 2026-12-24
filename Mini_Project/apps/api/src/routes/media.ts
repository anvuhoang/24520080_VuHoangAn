// apps/api/src/routes/media.ts — signed direct upload (the file never passes through this server) and the small avatar proxy.
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { ALLOWED_MIME_TYPES, MAX_UPLOAD_BYTES, MEDIA_RULES, SignRequestSchema, sniffImageType, type AllowedMimeType } from '@s3t/contracts/media';
import { currentUser } from '../auth.ts';
import type { Media } from '../cloudinary.ts';
import { issuesOf } from '../http.ts';

const NOT_CONFIGURED = { error: 'Media storage is not configured on this server.' };

export function mediaRoutes(media: Media | undefined, auth: ReturnType<typeof import('../auth.ts').requireAuth>) {
  const router = Router();

  // The API decides the name of the file, so the browser cannot choose where it lands or overwrite someone else's file.
  router.post('/api/v2/media/sign', auth, (req, res) => {
    if (!media) return res.status(503).json(NOT_CONFIGURED);
    const parsed = SignRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid upload request.', issues: issuesOf(parsed.error) });
    const { kind } = parsed.data;
    // a random name: two uploads in the same millisecond can never overwrite each other
    res.json(media.sign(`${MEDIA_RULES[kind].folder}/${currentUser(res).uid}/${randomUUID()}`, kind));
  });

  // a small avatar proxied in memory by Multer (>= 2.3.0), with a size limit and a magic-byte check: the one file that passes through.
  const avatarUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0, parts: 1, headerPairs: 50 },
    // synchronous first gate on the declared type; the bytes are checked after, because the declaration can lie
    fileFilter: (_req, file, accept) => accept(null, (ALLOWED_MIME_TYPES as readonly string[]).includes(file.mimetype)),
  }).single('avatar');

  router.post('/api/v2/avatar', auth, avatarUpload, async (req, res) => {
    if (!media) return res.status(503).json(NOT_CONFIGURED);
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'Send one image in the "avatar" field (JPEG, PNG or WebP, at most 5 MB).' });
    const sniffed = sniffImageType(file.buffer.subarray(0, 12));
    if (sniffed === null || sniffed !== (file.mimetype as AllowedMimeType)) return res.status(400).json({ error: 'The file is not the image it claims to be.' });
    const avatarUrl = await media.uploadImage({ publicId: `avatars/${currentUser(res).uid}`, body: file.buffer, contentType: sniffed });
    res.status(201).json({ avatarUrl });
  });

  return router;
}
