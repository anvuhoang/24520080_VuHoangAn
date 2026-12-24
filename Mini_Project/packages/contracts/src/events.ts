// packages/contracts/src/events.ts — the real-time events of the hub. One channel, one name per kind of change, one schema per name.
// The API publishes them from MongoDB change streams; the browser parses each one before it touches the screen.
import { z } from 'zod';
import { PetitionUpdateSchema } from './dossier.ts';
import { MatchSchema, ReactionSchema } from './football.ts';
import { PostSchema } from './post.ts';
import { ReelSchema } from './reel.ts';

export const PULSE_CHANNEL = 'pulse';

export const EVENT_SCHEMAS = {
  'post.inserted': PostSchema,
  'reel.inserted': ReelSchema,
  'petition.updated': PetitionUpdateSchema,
  'match.inserted': MatchSchema,
  'reaction.inserted': ReactionSchema,
} as const;
export type PulseEventName = keyof typeof EVENT_SCHEMAS;
export const PULSE_EVENT_NAMES = Object.keys(EVENT_SCHEMAS) as PulseEventName[];

export type PulseEvent = { [K in PulseEventName]: { name: K; data: z.infer<(typeof EVENT_SCHEMAS)[K]> } }[PulseEventName];

// Parse one event from the wire; null for an unknown name or a payload that does not match (it is dropped, not shown).
export function parsePulseEvent(name: string, payload: unknown): PulseEvent | null {
  if (!Object.hasOwn(EVENT_SCHEMAS, name)) return null; // not `in`: 'constructor' and '__proto__' are inherited
  const key = name as PulseEventName;
  const parsed = EVENT_SCHEMAS[key].safeParse(payload);
  return parsed.success ? ({ name: key, data: parsed.data } as PulseEvent) : null;
}
