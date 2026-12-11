// Firebase modular SDK (v10+ style): Google sign-in and a fresh ID token for every request.
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';

export function createAuthService({ firebase, emulatorUrl }) {
  const auth = getAuth(initializeApp(firebase));
  if (emulatorUrl) connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true });

  return {
    onChange: (listener) =>
      onAuthStateChanged(auth, (user) => listener(user ? { uid: user.uid, name: user.displayName || 'Supporter' } : null)),
    signIn: () => signInWithPopup(auth, new GoogleAuthProvider()),
    signOut: () => signOut(auth),
    // the SDK renews an expired token by itself
    getToken: async () => {
      if (!auth.currentUser) throw new Error('Sign in first.');
      return auth.currentUser.getIdToken();
    }
  };
}
