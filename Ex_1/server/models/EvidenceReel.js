// server/models/EvidenceReel.js
import mongoose from 'mongoose';

const evidenceReelSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    playerTag: { type: String, required: true, enum: ['Himass', 'TanVuu'] },
    stage: { type: String, default: 'PGS Finals', trim: true },
    videoUrl: { type: String, required: true, trim: true },
    fps: { type: Number, required: true, default: 60, min: 1 },
    verticalRecoilDeg: { type: Number, required: true, min: 0 },
    syncOffsetMs: { type: Number, default: 0 },
    endorsements: { type: Number, default: 0, min: 0 }
  },
  { timestamps: true }
);

evidenceReelSchema.index({ createdAt: -1, endorsements: -1 });

export const EvidenceReel =
  mongoose.models.EvidenceReel ||
  mongoose.model('EvidenceReel', evidenceReelSchema);
