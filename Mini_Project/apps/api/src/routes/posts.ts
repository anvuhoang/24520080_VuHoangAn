// apps/api/src/routes/posts.ts — the evidence feed.
import { Router } from 'express';
import { CreatePostSchema } from '@s3t/contracts/post';
import { currentUser, displayName, type requireAuth } from '../auth.ts';
import type { Media } from '../cloudinary.ts';
import { createOnce, issuesOf, PageQuerySchema } from '../http.ts';
import { toPostDto, type Models } from '../models.ts';
import { checkUpload } from './uploads.ts';

export function postRoutes(models: Models, media: Media | undefined, auth: ReturnType<typeof requireAuth>, log: (message: string) => void) {
  const router = Router();
  const { Post } = models;

  router.get('/api/v2/posts', async (req, res) => {
    const parsed = PageQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid page request.', issues: issuesOf(parsed.error) });
    const { limit, before } = parsed.data;
    const docs = await Post.find(before ? { createdAt: { $lt: new Date(before) } } : {}).sort({ createdAt: -1, _id: -1 }).limit(limit).lean().exec();
    res.json(docs.map(toPostDto));
  });

  router.post('/api/v2/posts', auth, async (req, res) => {
    const parsed = CreatePostSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid post.', issues: issuesOf(parsed.error) });
    if (!media) return res.status(503).json({ error: 'Media storage is not configured on this server.' });
    const user = currentUser(res);
    const { caption, publicId, clientRequestId } = parsed.data;
    const find = async () => {
      const found = clientRequestId ? await Post.findOne({ authorUid: user.uid, clientRequestId }).lean().exec() : null;
      return found ? toPostDto(found) : null;
    };
    // a repeated request is answered before anything else is checked or any file is looked up
    const again = await find();
    if (again) return res.status(200).json(again);

    const checked = await checkUpload(media, user.uid, publicId, 'image', log);
    if (!checked.ok) return res.status(checked.status).json({ error: checked.error });
    const { doc, created } = await createOnce(find, async () =>
      toPostDto((await Post.create({ authorUid: user.uid, username: displayName(user), caption, mediaUrl: checked.secureUrl, publicId, ...(clientRequestId ? { clientRequestId } : {}) })).toObject())
    );
    res.status(created ? 201 : 200).json(doc);
  });

  return router;
}
