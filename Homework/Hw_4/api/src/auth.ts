// Homework/Hw_4/api/src/auth.ts — Firebase ID token guard. The verifier is passed in: firebase-admin in production, a fake in tests.
import type { NextFunction, Request, Response } from 'express';

export interface AuthUser {
  uid: string;
  name: string | undefined;
  email: string | undefined;
}

export type VerifyIdToken = (token: string) => Promise<AuthUser>;

// `Bearer <token>`, one space, nothing else. Anything else is no token at all.
const BEARER = /^Bearer ([A-Za-z0-9._~+/=-]+)$/;

// A Firebase uid is at most 128 characters; it ends up in storage keys, so only a safe alphabet is accepted.
const SAFE_UID = /^[A-Za-z0-9_-]{1,128}$/;

export function requireAuth(verifyIdToken: VerifyIdToken) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const match = BEARER.exec(req.get('authorization') ?? '');
    if (!match?.[1]) {
      res.status(401).set('WWW-Authenticate', 'Bearer').json({ error: 'Sign in first: a Bearer ID token is required.' });
      return;
    }
    let user: AuthUser;
    try {
      user = await verifyIdToken(match[1]);
    } catch {
      // expired, revoked, signed by someone else, for another project: the reason is not sent to the client
      res.status(401).set('WWW-Authenticate', 'Bearer error="invalid_token"').json({ error: 'The ID token is not valid.' });
      return;
    }
    if (!SAFE_UID.test(user.uid)) {
      res.status(401).json({ error: 'The ID token is not valid.' });
      return;
    }
    res.locals['user'] = user;
    next();
  };
}

// The user that requireAuth put on the response. Throws if a route forgot the guard: better a 500 than an anonymous write.
export function currentUser(res: Response): AuthUser {
  const user = res.locals['user'] as AuthUser | undefined;
  if (!user) throw new Error('Route reached without requireAuth.');
  return user;
}

// A display name for posts: the name in the token, else the part of the email before @, else "anonymous".
export function displayName(user: AuthUser): string {
  const fromToken = user.name?.trim() || user.email?.split('@')[0]?.trim() || 'anonymous';
  return fromToken.slice(0, 60);
}
