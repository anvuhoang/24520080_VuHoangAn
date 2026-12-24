// packages/contracts/src/tracker.ts — the Man Dan FC tracker as the API sends it.
import { z } from 'zod';
import { MatchSchema, ReactionSchema, StandingRowSchema } from './football.ts';

export const TrackerStateSchema = z.object({
  baseline: z.array(StandingRowSchema),
  matches: z.array(MatchSchema),
  reactions: z.array(ReactionSchema),
});
export type TrackerState = z.infer<typeof TrackerStateSchema>;
