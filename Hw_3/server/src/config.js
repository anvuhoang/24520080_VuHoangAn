// Reads the environment once and refuses to start on a missing or unsafe value.
export function readConfig(env = process.env) {
  const required = ['MONGODB_URI', 'FIREBASE_PROJECT_ID', 'PUSHER_APP_ID', 'PUSHER_KEY', 'PUSHER_SECRET'];
  const missing = required.filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`Missing environment variables: ${missing.join(', ')}`);

  const production = env.NODE_ENV === 'production';
  // the emulator accepts unsigned tokens: anyone could sign in as anyone
  if (production && env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('FIREBASE_AUTH_EMULATOR_HOST must not be set when NODE_ENV=production.');
  }

  return {
    port: Number(env.PORT) || 3305,
    mongoUri: env.MONGODB_URI,
    firebaseProjectId: env.FIREBASE_PROJECT_ID,
    trustProxy: Number(env.TRUST_PROXY) || 0,
    production,
    pusher: {
      appId: env.PUSHER_APP_ID,
      key: env.PUSHER_KEY,
      secret: env.PUSHER_SECRET,
      ...(env.PUSHER_HOST
        ? { host: env.PUSHER_HOST, port: env.PUSHER_PORT, useTLS: false }
        : { cluster: env.PUSHER_CLUSTER || 'ap1', useTLS: true })
    }
  };
}
