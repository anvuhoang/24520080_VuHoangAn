// apps/api/src/routes/reels.ts — Handcam POV reels: short videos uploaded straight to Cloudinary, with optional recoil telemetry.
import { Router } from 'express';
import { CreateReelSchema } from '@s3t/contracts/reel';
import { currentUser, displayName, type requireAuth } from '../auth.ts';
import type { Media } from '../cloudinary.ts';
import { createOnce, issuesOf, PageQuerySchema } from '../http.ts';
import { toReelDto, type Models } from '../models.ts';
import { checkUpload } from './uploads.ts';

// Cloudinary makes a still of a video when the URL ends in .jpg
const posterOf = (videoUrl: string) => videoUrl.replace(/\.[A-Za-z0-9]+$/, '.jpg');

export function reelRoutes(models: Models, media: Media | undefined, auth: ReturnType<typeof requireAuth>, log: (message: string) => void) {
  const router = Router();
  const { Reel } = models;

  router.get('/api/v2/reels', async (req, res) => {
    const parsed = PageQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid page request.', issues: issuesOf(parsed.error) });
    const { limit, before } = parsed.data;
    const docs = await Reel.find(before ? { createdAt: { $lt: new Date(before) } } : {}).sort({ createdAt: -1, _id: -1 }).limit(limit).lean().exec();
    res.json(docs.map(toReelDto));
  });

  router.post('/api/v2/reels', auth, async (req, res) => {
    const parsed = CreateReelSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid reel.', issues: issuesOf(parsed.error) });
    if (!media) return res.status(503).json({ error: 'Media storage is not configured on this server.' });
    const user = currentUser(res);
    const { caption, publicId, clientRequestId, telemetry } = parsed.data;
    const find = async () => {
      const found = await Reel.findOne({ authorUid: user.uid, clientRequestId }).lean().exec();
      return found ? toReelDto(found) : null;
    };
    const again = await find();
    if (again) return res.status(200).json(again);

    const checked = await checkUpload(media, user.uid, publicId, 'video', log);
    if (!checked.ok) return res.status(checked.status).json({ error: checked.error });
    const { doc, created } = await createOnce(find, async () =>
      toReelDto((await Reel.create({ authorUid: user.uid, username: displayName(user), caption, videoUrl: checked.secureUrl, posterUrl: posterOf(checked.secureUrl), publicId, clientRequestId, ...(telemetry ? { telemetry } : {}) })).toObject())
    );
    res.status(created ? 201 : 200).json(doc);
  });

  return router;
}
