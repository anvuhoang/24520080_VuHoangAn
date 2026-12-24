// packages/contracts/src/reel.ts — a Handcam POV reel: a short video uploaded straight to Cloudinary, with optional recoil telemetry.
import { z } from 'zod';
import { CAPTION_MAX, OBJECT_ID, USERNAME_MAX } from './post.ts';

export const MAX_TELEMETRY_POINTS = 600;

// One sample of the recoil trace: seconds into the clip, and the sideways/upward kick in the range -1..1.
export const TelemetryPointSchema = z.object({ t: z.number().min(0).max(600), x: z.number().min(-1).max(1), y: z.number().min(-1).max(1) });
export type TelemetryPoint = z.infer<typeof TelemetryPointSchema>;
// Strictly increasing in time, so a player can find "the sample for this moment" by scanning forward.
export const TelemetrySchema = z.array(TelemetryPointSchema).max(MAX_TELEMETRY_POINTS).refine((points) => points.every((p, i) => points[i - 1] === undefined || p.t > (points[i - 1] as TelemetryPoint).t), 'Samples must be in increasing time order.');

export const ReelSchema = z.object({
  _id: z.string().regex(OBJECT_ID),
  authorUid: z.string().min(1).max(128),
  username: z.string().min(1).max(USERNAME_MAX),
  caption: z.string().min(1).max(CAPTION_MAX),
  videoUrl: z.url({ protocol: /^https?$/ }),
  posterUrl: z.url({ protocol: /^https?$/ }).optional(),
  telemetry: TelemetrySchema.optional(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Reel = z.infer<typeof ReelSchema>;
export const ReelListSchema = z.array(ReelSchema);

export const CreateReelSchema = z
  .object({
    caption: z.string().trim().min(1).max(CAPTION_MAX),
    publicId: z.string().min(1).max(200),
    clientRequestId: z.uuid(),
    telemetry: TelemetrySchema.optional(),
  })
  .strict();
export type CreateReel = z.infer<typeof CreateReelSchema>;

// The telemetry sample that applies at `time`: the last one at or before it. Binary search, so a 60 fps loop stays cheap.
export function sampleAt(points: readonly TelemetryPoint[], time: number): TelemetryPoint | null {
  let low = 0;
  let high = points.length - 1;
  let found: TelemetryPoint | null = null;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const point = points[mid];
    if (!point) break;
    if (point.t <= time) {
      found = point;
      low = mid + 1;
    } else high = mid - 1;
  }
  return found;
}
