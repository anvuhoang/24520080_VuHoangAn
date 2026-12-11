import mongoose from 'mongoose';

const signatureSchema = new mongoose.Schema(
  {
    reelId: { type: mongoose.Schema.Types.ObjectId, ref: 'EvidenceReel', required: true },
    voterHash: { type: String, required: true, minlength: 64, maxlength: 64 }
  },
  { timestamps: true }
);

// one signature per voter and reel: the database refuses the second one (E11000), also under concurrency
signatureSchema.index({ reelId: 1, voterHash: 1 }, { unique: true });

export const AppealSignature = mongoose.model('AppealSignature', signatureSchema);
