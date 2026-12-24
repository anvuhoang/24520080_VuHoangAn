// apps/web/src/auth/firebaseAuth.ts — AuthClient on the Firebase modular SDK (v9+ API, tree-shakeable imports).
import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  browserLocalPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import type { FirebaseSettings } from '../env.ts';
import type { AuthClient, SessionUser } from './authClient.ts';

const toSessionUser = (user: User): SessionUser => ({
  uid: user.uid,
  email: user.email,
  displayName: user.displayName,
  getIdToken: () => user.getIdToken(),
});

export function createFirebaseAuthClient(settings: FirebaseSettings): AuthClient {
  // initializeAuth WITHOUT a popup/redirect resolver: this app only uses email and password, and getAuth() would add a resolver
  // that loads Google's script (apis.google.com), which the page's Content-Security-Policy (script-src 'self') rightly refuses.
  const auth = initializeAuth(initializeApp({ apiKey: settings.apiKey, authDomain: settings.authDomain, projectId: settings.projectId }), {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  });
  if (settings.emulatorUrl) connectAuthEmulator(auth, settings.emulatorUrl, { disableWarnings: true });
  return {
    subscribe: (listener) => onAuthStateChanged(auth, (user) => listener(user ? toSessionUser(user) : null)),
    signIn: async (email, password) => void (await signInWithEmailAndPassword(auth, email, password)),
    signUp: async (email, password) => void (await createUserWithEmailAndPassword(auth, email, password)),
    signOut: () => signOut(auth),
  };
}
