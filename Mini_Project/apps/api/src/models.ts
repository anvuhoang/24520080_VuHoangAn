// apps/api/src/models.ts — Mongoose 8: Post, Reel, Dossier, Signature, Match and Reaction. Async/await only; no callbacks, no deprecated flags.
// Every model that a feed reads is indexed on createdAt (newest first, _id breaks ties). Every model that a client can submit twice
// has a unique index on (author, clientRequestId): the second submit finds the first instead of creating a duplicate.
import mongoose from 'mongoose';
import type { Dossier as DossierDto } from '@s3t/contracts/dossier';
import type { Match, Reaction } from '@s3t/contracts/football';
import { CAPTION_MAX, USERNAME_MAX, type Post as PostDto } from '@s3t/contracts/post';
import type { Reel as ReelDto } from '@s3t/contracts/reel';

const timestamps = { timestamps: true, versionKey: false } as const;
const idempotent = { type: String, maxlength: 36 } as const;

function once<T>(name: string, make: () => T): T {
  // re-use a compiled model when the module is loaded twice (test watchers)
  return (mongoose.models[name] as T | undefined) ?? make();
}

const postSchema = new mongoose.Schema(
  {
    authorUid: { type: String, required: true, index: true, maxlength: 128 },
    username: { type: String, required: true, trim: true, maxlength: USERNAME_MAX },
    caption: { type: String, required: true, trim: true, maxlength: CAPTION_MAX },
    mediaUrl: { type: String, required: true, maxlength: 2048 },
    // the Cloudinary file this post shows; one file can be published once
    publicId: { type: String, required: true, unique: true, maxlength: 200 },
    clientRequestId: idempotent,
  },
  timestamps
);
postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ authorUid: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } });

const reelSchema = new mongoose.Schema(
  {
    authorUid: { type: String, required: true, index: true, maxlength: 128 },
    username: { type: String, required: true, trim: true, maxlength: USERNAME_MAX },
    caption: { type: String, required: true, trim: true, maxlength: CAPTION_MAX },
    videoUrl: { type: String, required: true, maxlength: 2048 },
    posterUrl: { type: String, maxlength: 2048 },
    publicId: { type: String, required: true, unique: true, maxlength: 200 },
    telemetry: { type: [{ t: Number, x: Number, y: Number, _id: false }], default: undefined },
    clientRequestId: idempotent,
  },
  timestamps
);
reelSchema.index({ createdAt: -1, _id: -1 });
reelSchema.index({ authorUid: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } });

const dossierSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    summary: { type: String, required: true, trim: true, maxlength: 1000 },
    evidence: { type: [{ claim: { type: String, maxlength: 300 }, source: { type: String, maxlength: 2048 }, _id: false }], default: [] },
    // the petition counter: changed only by $inc, in the same transaction that records the signature
    signatures: { type: Number, required: true, default: 0, min: 0 },
  },
  timestamps
);
dossierSchema.index({ createdAt: -1, _id: -1 });

// One row per (dossier, person): the unique index is what stops a second signature.
const signatureSchema = new mongoose.Schema({ dossierId: { type: mongoose.Schema.Types.ObjectId, required: true }, uid: { type: String, required: true, maxlength: 128 } }, timestamps);
signatureSchema.index({ dossierId: 1, uid: 1 }, { unique: true });

const matchSchema = new mongoose.Schema(
  {
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    opponent: { type: String, required: true, trim: true, maxlength: 40 },
    home: { type: Boolean, required: true },
    goalsFor: { type: Number, required: true, min: 0, max: 30 },
    goalsAgainst: { type: Number, required: true, min: 0, max: 30 },
  },
  timestamps
);
matchSchema.index({ date: -1, _id: -1 });

const reactionSchema = new mongoose.Schema(
  {
    matchId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    authorUid: { type: String, required: true, maxlength: 128 },
    author: { type: String, required: true, trim: true, maxlength: 30 },
    text: { type: String, required: true, trim: true, maxlength: 140 },
    emoji: { type: String, required: true, maxlength: 8 },
    clientRequestId: idempotent,
  },
  timestamps
);
reactionSchema.index({ createdAt: -1, _id: -1 });
reactionSchema.index({ authorUid: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } });

export const Post = once('Post', () => mongoose.model('Post', postSchema));
export const Reel = once('Reel', () => mongoose.model('Reel', reelSchema));
export const Dossier = once('Dossier', () => mongoose.model('Dossier', dossierSchema));
export const Signature = once('Signature', () => mongoose.model('Signature', signatureSchema));
export const MatchModel = once('Match', () => mongoose.model('Match', matchSchema));
export const ReactionModel = once('Reaction', () => mongoose.model('Reaction', reactionSchema));

export interface Models {
  Post: typeof Post;
  Reel: typeof Reel;
  Dossier: typeof Dossier;
  Signature: typeof Signature;
  Match: typeof MatchModel;
  Reaction: typeof ReactionModel;
}
export const models: Models = { Post, Reel, Dossier, Signature, Match: MatchModel, Reaction: ReactionModel };
export const ALL_MODELS = [Post, Reel, Dossier, Signature, MatchModel, ReactionModel] as const;

type Dated = Date | string;
const iso = (value: Dated) => new Date(value).toISOString();

// The one shape of each thing that leaves the API (and goes to Pusher): no __v, no updatedAt, no client request id, dates as ISO strings.
export function toPostDto(doc: { _id: unknown; authorUid: string; username: string; caption: string; mediaUrl: string; createdAt: Dated }): PostDto {
  return { _id: String(doc._id), authorUid: doc.authorUid, username: doc.username, caption: doc.caption, mediaUrl: doc.mediaUrl, createdAt: iso(doc.createdAt) };
}

export function toReelDto(doc: { _id: unknown; authorUid: string; username: string; caption: string; videoUrl: string; posterUrl?: string | null | undefined; telemetry?: ReadonlyArray<{ t?: number | null | undefined; x?: number | null | undefined; y?: number | null | undefined }> | null | undefined; createdAt: Dated }): ReelDto {
  return {
    _id: String(doc._id),
    authorUid: doc.authorUid,
    username: doc.username,
    caption: doc.caption,
    videoUrl: doc.videoUrl,
    ...(doc.posterUrl ? { posterUrl: doc.posterUrl } : {}),
    ...(doc.telemetry && doc.telemetry.length > 0 ? { telemetry: doc.telemetry.map(({ t, x, y }) => ({ t: t ?? 0, x: x ?? 0, y: y ?? 0 })) } : {}),
    createdAt: iso(doc.createdAt),
  };
}

export function toDossierDto(doc: { _id: unknown; title: string; summary: string; evidence?: ReadonlyArray<{ claim?: string | null | undefined; source?: string | null | undefined }> | null | undefined; signatures: number; createdAt: Dated }): DossierDto {
  return {
    _id: String(doc._id),
    title: doc.title,
    summary: doc.summary,
    evidence: (doc.evidence ?? []).flatMap((item) => (item.claim && item.source ? [{ claim: item.claim, source: item.source }] : [])),
    signatures: doc.signatures,
    createdAt: iso(doc.createdAt),
  };
}

export function toMatchDto(doc: { _id: unknown; date: string; opponent: string; home: boolean; goalsFor: number; goalsAgainst: number }): Match {
  return { id: String(doc._id), date: doc.date, opponent: doc.opponent, home: doc.home, goalsFor: doc.goalsFor, goalsAgainst: doc.goalsAgainst };
}

export function toReactionDto(doc: { _id: unknown; matchId: unknown; author: string; text: string; emoji: string; createdAt: Dated }): Reaction {
  return { id: String(doc._id), matchId: String(doc.matchId), author: doc.author, text: doc.text, emoji: doc.emoji as Reaction['emoji'], createdAt: iso(doc.createdAt) };
}
