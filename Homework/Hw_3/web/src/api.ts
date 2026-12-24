// Homework/Hw_3/web/src/api.ts — calls to the API; every answer is parsed with the shared schemas.
import { ErrorBodySchema, StateSchema, type State } from '@hw3/contracts/api';
import { ReactionSchema, type Reaction, type ReactionInput } from '@hw3/contracts/football';

export class ApiError extends Error {}

async function message(response: Response): Promise<string> {
  const body = ErrorBodySchema.safeParse(await response.json().catch(() => null));
  return body.success ? body.data.error : `The server answered ${response.status}.`;
}

export async function fetchState(fetchImpl: typeof fetch = fetch): Promise<State> {
  const response = await fetchImpl('/api/state');
  if (!response.ok) throw new ApiError(await message(response));
  return StateSchema.parse(await response.json());
}

export async function postReaction(input: ReactionInput, fetchImpl: typeof fetch = fetch): Promise<Reaction> {
  const response = await fetchImpl('/api/reactions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  if (!response.ok) throw new ApiError(await message(response));
  return ReactionSchema.parse(await response.json());
}
