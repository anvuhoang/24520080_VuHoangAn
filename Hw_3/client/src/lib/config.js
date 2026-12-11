// Public configuration from the build environment. There is no built-in demo account or fallback token: an
// unconfigured build says what is missing and does nothing else.
const REQUIRED = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_PUSHER_KEY'
];

export function readClientConfig(env) {
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) return { config: null, missing };
  return {
    missing,
    config: {
      firebase: {
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        appId: env.VITE_FIREBASE_APP_ID
      },
      emulatorUrl: env.VITE_FIREBASE_AUTH_EMULATOR_URL || '',
      pusher: {
        key: env.VITE_PUSHER_KEY,
        cluster: env.VITE_PUSHER_CLUSTER || 'ap1',
        host: env.VITE_PUSHER_HOST || '',
        port: Number(env.VITE_PUSHER_PORT) || 0
      }
    }
  };
}
