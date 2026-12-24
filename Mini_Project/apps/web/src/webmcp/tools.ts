// apps/web/src/webmcp/tools.ts — what a browser agent may do on this page.
//   read-only tools: latest evidence, dossiers, the losing streak. They change nothing.
//   sign_petition: WRITES. It never runs on the agent's word alone: the input is validated with Zod, and the person must say yes
//   in a consent dialog (through the agent's requestUserInteraction when the browser has one, always through our own <dialog>).
import { z } from 'zod';
import { CLUB, buildStandings, losingStreak, relegationGap } from '@s3t/contracts/football';
import { OBJECT_ID } from '@s3t/contracts/post';
import type { HubState } from '../state/hubReducer.ts';
import type { PetitionResult } from '../dossier/usePetition.ts';
import { text, type ModelContextLike, type ToolDefinition } from './modelContext.ts';

export interface ToolDeps {
  snapshot: () => HubState;
  sign: (dossierId: string) => Promise<PetitionResult>;
  // asks the person; true only for an explicit yes
  consent: (question: string) => Promise<boolean>;
}

const SignInput = z.strictObject({ dossierId: z.string().regex(OBJECT_ID) });
const none = { type: 'object', properties: {}, additionalProperties: false } as const;

export function buildTools({ snapshot, sign, consent }: ToolDeps): ToolDefinition[] {
  return [
    {
      name: 'get_latest_evidence',
      description: 'The five newest pieces of community evidence (author, description, image URL).',
      inputSchema: none,
      annotations: { readOnlyHint: true },
      async execute() {
        const latest = snapshot().posts.slice(0, 5).map((p) => ({ author: p.username, caption: p.caption, mediaUrl: p.mediaUrl, createdAt: p.createdAt }));
        return text(JSON.stringify(latest));
      },
    },
    {
      name: 'list_dossiers',
      description: 'The verified dossiers with their id, title and current petition total.',
      inputSchema: none,
      annotations: { readOnlyHint: true },
      async execute() {
        return text(JSON.stringify(snapshot().dossiers.map((d) => ({ id: d._id, title: d.title, signatures: d.signatures }))));
      },
    },
    {
      name: 'get_losing_streak',
      description: `${CLUB}'s current run of consecutive defeats and its points gap to the team second from the bottom.`,
      inputSchema: none,
      annotations: { readOnlyHint: true },
      async execute() {
        const { tracker } = snapshot();
        if (!tracker) return text('The tracker has not loaded yet.', true);
        const gap = relegationGap(buildStandings(tracker.baseline, tracker.matches));
        return text(JSON.stringify({ club: CLUB, consecutiveDefeats: losingStreak(tracker.matches), gap }));
      },
    },
    {
      name: 'sign_petition',
      description: 'Sign the petition of a dossier on behalf of the signed-in person. The person is asked to confirm first.',
      inputSchema: { type: 'object', properties: { dossierId: { type: 'string', pattern: OBJECT_ID.source } }, required: ['dossierId'], additionalProperties: false },
      annotations: { readOnlyHint: false },
      async execute(input, agent) {
        const parsed = SignInput.safeParse(input);
        if (!parsed.success) return text('dossierId must be the 24-character id of a dossier.', true);
        const dossier = snapshot().dossiers.find((d) => d._id === parsed.data.dossierId);
        if (!dossier) return text('There is no such dossier on this page. Call list_dossiers first.', true);
        const question = `An AI agent wants to sign the petition “${dossier.title}” for you. Allow it?`;
        const ask = () => consent(question);
        const allowed = agent?.requestUserInteraction ? await agent.requestUserInteraction(ask) : await ask();
        if (!allowed) return text('The person declined. Nothing was signed.', true);
        const result = await sign(dossier._id);
        return text(result.message, !result.signed && !result.alreadySigned);
      },
    },
  ];
}

// Registers every tool and returns nothing to clean up by hand: aborting the signal unregisters them all.
export function registerTools(context: ModelContextLike, deps: ToolDeps, signal: AbortSignal): string[] {
  const tools = buildTools(deps);
  for (const tool of tools) context.registerTool(tool, { signal });
  return tools.map((t) => t.name);
}
