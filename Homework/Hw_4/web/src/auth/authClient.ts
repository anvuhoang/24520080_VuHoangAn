// Homework/Hw_4/web/src/auth/authClient.ts — the small surface of authentication the app needs. The app depends on this interface;
// firebaseAuth.ts implements it with the modular Firebase SDK, and the tests implement it with a few lines.

export interface SessionUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  getIdToken(): Promise<string>;
}

export interface AuthClient {
  // calls the listener with the current user, then on every change; returns the unsubscribe function
  subscribe(listener: (user: SessionUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

// A message a person can act on. Firebase codes are mapped; anything else is generic on purpose.
export function describeAuthError(error: unknown): string {
  switch ((error as { code?: string }).code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is not correct.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'The sign-in service could not be reached.';
    default:
      return 'Signing in failed.';
  }
}
