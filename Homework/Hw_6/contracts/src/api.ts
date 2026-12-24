// Homework/Hw_6/contracts/src/api.ts — what the API sends, parsed again in the browser.
import { z } from 'zod';
import { MatchSchema, ReactionSchema, StandingRowSchema } from './football.ts';

export const StateSchema = z.strictObject({
  matches: z.array(MatchSchema),
  standings: z.array(StandingRowSchema),
  reactions: z.array(ReactionSchema),
});
export type State = z.infer<typeof StateSchema>;

export const ErrorBodySchema = z.object({ error: z.string() });
