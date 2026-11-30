// server/routes/reels.js
import { Router } from 'express';
import mongoose from 'mongoose';
import { EvidenceReel } from '../models/EvidenceReel.js';

export function createReelsRouter() {
  const router = Router();

  router.get('/', async (_req, res) => {
    const reels = await EvidenceReel.find()
      .sort({ createdAt: -1, endorsements: -1 })
      .lean();
    res.status(200).json(reels);
  });

  router.patch('/:id/endorse', async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid reel id' });
    }

    const updated = await EvidenceReel.findByIdAndUpdate(
      id,
      { $inc: { endorsements: 1 } },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ error: 'Reel not found' });
    }

    return res.status(200).json(updated);
  });

  return router;
}
