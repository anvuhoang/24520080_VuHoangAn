import mongoose from 'mongoose';

export const PLAYERS = ['Himass', 'TanVuu'];
export const STAGES = ['Group Stage', 'Survival Stage', 'Grand Finals'];

const reelSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    playerTag: { type: String, required: true, enum: PLAYERS },
    stage: { type: String, required: true, enum: STAGES },
    server: { type: String, required: true, trim: true, maxlength: 20 },
    videoUrl: { type: String, required: true, trim: true },
    fps: { type: Number, required: true, min: 1, max: 240 },
    verticalRecoilDeg: { type: Number, required: true, min: 0, max: 90 },
    syncOffsetMs: { type: Number, required: true },
    recordedAt: { type: Date, required: true },
    endorsements: { type: Number, default: 0, min: 0 }
  },
  { timestamps: true }
);

reelSchema.index({ recordedAt: -1 });

export const EvidenceReel = mongoose.model('EvidenceReel', reelSchema);
