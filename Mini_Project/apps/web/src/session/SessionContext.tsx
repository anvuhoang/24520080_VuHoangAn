// apps/web/src/session/SessionContext.tsx — who is signed in, and how a page asks for the sign-in dialog. The dialog itself is
// rendered once, here, so every page opens the same one.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { AuthClient, SessionUser } from '../auth/authClient.ts';
import SignInDialog from '../auth/SignInDialog.tsx';
import { useAuth } from '../auth/useAuth.ts';

export interface SessionValue {
  user: SessionUser | null;
  ready: boolean;
  canSignIn: boolean;
  openSignIn: () => void;
  signOut: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ auth, children }: { auth: AuthClient | null; children: ReactNode }) {
  const session = useAuth(auth);
  const [signingIn, setSigningIn] = useState(false);
  const openSignIn = useCallback(() => setSigningIn(true), []);
  const closeSignIn = useCallback(() => setSigningIn(false), []);
  const signOut = useCallback(() => void auth?.signOut(), [auth]);
  const { user } = session;
  const value = useMemo<SessionValue>(
    () => ({ user, ready: session.status === 'ready', canSignIn: auth !== null, openSignIn, signOut }),
    [user, session.status, auth, openSignIn, signOut]
  );
  return (
    <SessionContext value={value}>
      {children}
      {signingIn && auth && !user ? <SignInDialog client={auth} onClose={closeSignIn} /> : null}
    </SessionContext>
  );
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>.');
  return value;
}
