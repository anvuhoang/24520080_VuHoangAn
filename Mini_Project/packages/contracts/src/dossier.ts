// packages/contracts/src/dossier.ts — a verified dossier (a case file with a petition). The signature counter is owned by the server.
import { z } from 'zod';
import { OBJECT_ID } from './post.ts';

export const DossierSchema = z.object({
  _id: z.string().regex(OBJECT_ID),
  title: z.string().min(1).max(120),
  summary: z.string().min(1).max(1000),
  // the claims that were checked, each with where the proof is
  evidence: z.array(z.object({ claim: z.string().min(1).max(300), source: z.url({ protocol: /^https?$/ }) })).max(20),
  signatures: z.number().int().nonnegative(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Dossier = z.infer<typeof DossierSchema>;
export const DossierListSchema = z.array(DossierSchema);

// The answer to "sign this petition": the new total, and whether this person had already signed (then nothing was counted).
export const SignPetitionResultSchema = z.object({ signatures: z.number().int().nonnegative(), alreadySigned: z.boolean() });
export type SignPetitionResult = z.infer<typeof SignPetitionResultSchema>;

// The petition counter in a real-time event: only the new total, never a list of who signed.
export const PetitionUpdateSchema = z.object({ _id: z.string().regex(OBJECT_ID), signatures: z.number().int().nonnegative() });
export type PetitionUpdate = z.infer<typeof PetitionUpdateSchema>;
