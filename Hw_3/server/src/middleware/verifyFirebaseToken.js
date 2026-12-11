// Express 5 guard: `Authorization: Bearer <Firebase ID token>`, verified on the server (slide 32).
export function createVerifyFirebaseToken(verifyIdToken) {
  if (typeof verifyIdToken !== 'function') throw new TypeError('verifyIdToken is required');

  return async function verifyFirebaseToken(req, res, next) {
    const [, token] = /^Bearer ([\w-]+\.[\w-]+\.[\w-]*)$/.exec(req.get('authorization') ?? '') ?? [];
    if (!token) return res.status(401).set('WWW-Authenticate', 'Bearer').json({ error: 'Sign in first.' });
    try {
      req.user = await verifyIdToken(token);
    } catch {
      // the reason stays on the server: expired, wrong project and bad signature look the same to the caller
      return res.status(401).set('WWW-Authenticate', 'Bearer').json({ error: 'Your sign-in is not valid. Sign in again.' });
    }
    return next();
  };
}
