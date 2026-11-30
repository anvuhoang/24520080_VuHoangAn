// client/src/lib/firebase.js
// Firebase v10+ Modular SDK pattern (no legacy v8 firebase.auth() namespaces)

export function getFirebaseConfig(env = import.meta.env) {
  return {
    apiKey: env?.VITE_FIREBASE_API_KEY || '',
    authDomain: env?.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: env?.VITE_FIREBASE_PROJECT_ID || '',
    appId: env?.VITE_FIREBASE_APP_ID || ''
  };
}

export function isFirebaseConfigured(env = import.meta.env) {
  const cfg = getFirebaseConfig(env);
  return Boolean(cfg.apiKey && cfg.projectId && cfg.appId);
}

export async function signInWithModularGoogle({
  firebaseAppModule,
  firebaseAuthModule,
  env = import.meta.env
} = {}) {
  if (!isFirebaseConfigured(env) || !firebaseAppModule || !firebaseAuthModule) {
    return {
      uid: 'local-supporter-01',
      name: 'Vu Hoang An (Local)',
      token: 'demo-bearer-token'
    };
  }

  const { initializeApp, getApps } = firebaseAppModule;
  const { getAuth, GoogleAuthProvider, signInWithPopup } = firebaseAuthModule;
  const config = getFirebaseConfig(env);
  const app = getApps().length ? getApps()[0] : initializeApp(config);
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(auth, provider);
  const token = await credential.user.getIdToken();

  return {
    uid: credential.user.uid,
    name: credential.user.displayName || 'Verified Supporter',
    token
  };
}
