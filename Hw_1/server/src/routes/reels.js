import { Router } from 'express';
import mongoose from 'mongoose';
import { AppealSignature } from '../models/AppealSignature.js';
import { EvidenceReel } from '../models/EvidenceReel.js';

const DUPLICATE_KEY = 11000;

// Insert the signature and increase the counter in ONE transaction: both happen or neither does.
// Done as two separate writes, a failure between them leaves a signature that was never counted, and the voter is
// then told 409 for a vote that is missing.
async function sign(reelId, voterHash) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const reel = await EvidenceReel.findByIdAndUpdate(
        reelId,
        { $inc: { endorsements: 1 } },
        { new: true, session, lean: true }
      );
      if (!reel) return null;
      await AppealSignature.create([{ reelId, voterHash }], { session });
      return reel;
    });
  } finally {
    await session.endSession();
  }
}

export function createReelsRouter({ voter, rateLimit }) {
  const router = Router();

  router.get('/', voter, async (req, res) => {
    const [reels, mine] = await Promise.all([
      EvidenceReel.find().sort({ recordedAt: -1, _id: -1 }).limit(50).lean(),
      AppealSignature.find({ voterHash: req.voterHash }).select('reelId').lean()
    ]);
    const signed = new Set(mine.map((signature) => String(signature.reelId)));
    res.set('Cache-Control', 'private, no-store');
    res.json(reels.map((reel) => ({ ...reel, signedByMe: signed.has(String(reel._id)) })));
  });

  async function endorse(req, res) {
    const { id } = req.params;
    if (!/^[a-f\d]{24}$/i.test(id)) return res.status(400).json({ error: 'Invalid reel id' });
    try {
      const reel = await sign(id, req.voterHash);
      if (!reel) return res.status(404).json({ error: 'Reel not found' });
      return res.status(201).json({ _id: reel._id, endorsements: reel.endorsements, signedByMe: true });
    } catch (error) {
      if (error?.code !== DUPLICATE_KEY) throw error;
      const reel = await EvidenceReel.findById(id).select('endorsements').lean();
      return res
        .status(409)
        .json({ error: 'You have already signed this reel.', endorsements: reel?.endorsements ?? 0 });
    }
  }

  // slide 19 names PATCH …/endorse, the code contract on slide 30 names POST …/signatures: one handler serves both
  router.patch('/:id/endorse', rateLimit, voter, endorse);
  router.post('/:id/signatures', rateLimit, voter, endorse);

  return router;
}
