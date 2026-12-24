// apps/api/src/http.ts — small pieces the routes share.
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { OBJECT_ID } from '@s3t/contracts/post';
import { currentUser } from './auth.ts';

export const issuesOf = (error: z.ZodError) => error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));

export const PageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  before: z.iso.datetime({ offset: true }).optional(),
});

export const isObjectId = (value: unknown): value is string => typeof value === 'string' && OBJECT_ID.test(value);

export const isDuplicateKey = (error: unknown) => typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000;

// Idempotent create: if the same person already sent this request id, answer with what they created; never a second row.
// The unique index decides a race between two simultaneous submits: the loser finds the winner's document.
export async function createOnce<T>(find: () => Promise<T | null>, create: () => Promise<T>): Promise<{ doc: T; created: boolean }> {
  const existing = await find();
  if (existing) return { doc: existing, created: false };
  try {
    return { doc: await create(), created: true };
  } catch (error) {
    if (isDuplicateKey(error)) {
      const winner = await find();
      if (winner) return { doc: winner, created: false };
    }
    throw error;
  }
}

// After requireAuth: only the Firebase uids in ADMIN_UIDS pass.
export function requireAdmin(adminUids: readonly string[]) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    if (!adminUids.includes(currentUser(res).uid)) {
      res.status(403).json({ error: 'This action is for the site administrators.' });
      return;
    }
    next();
  };
}
