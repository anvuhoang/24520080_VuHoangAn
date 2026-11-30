// server/middleware/verifyFirebaseToken.js

export function createVerifyFirebaseToken(verifyIdToken) {
  return async function verifyFirebaseToken(req, res, next) {
    const authHeader = req.headers?.authorization;
    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing token' });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return res.status(401).json({ error: 'Missing token' });
    }

    try {
      if (typeof verifyIdToken !== 'function') {
        return res.status(401).json({ error: 'Token verifier not configured' });
      }
      const decoded = await verifyIdToken(token);
      if (!decoded || !decoded.uid) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      req.user = decoded;
      return next();
    } catch {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  };
}
