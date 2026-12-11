// Exercise/Ex_0/src/auth/useAuth.ts — the signed-in user. ONE subscription for the life of the component.
// Exercise 0.1: the legacy code had useEffect(..., [user, username]), so typing a username re-subscribed to Firebase on
// every keystroke. The only dependency here is the client itself, which never changes.
import { useEffect, useState } from 'react';
import type { AuthClient, SessionUser } from './authClient.ts';

export interface Session {
  status: 'loading' | 'ready';
  user: SessionUser | null;
}

export function useAuth(client: AuthClient | null): Session {
  const [session, setSession] = useState<Session>({ status: client ? 'loading' : 'ready', user: null });

  useEffect(() => {
    if (!client) return undefined;
    return client.subscribe((user) => setSession({ status: 'ready', user }));
  }, [client]);

  return session;
}
