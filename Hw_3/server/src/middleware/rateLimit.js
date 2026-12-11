// A fixed window per signed-in user. In memory: one server process.
export function createRateLimit({ limit = 20, windowMs = 10_000, now = Date.now } = {}) {
  const windows = new Map();
  return function rateLimit(req, res, next) {
    const time = now();
    let window = windows.get(req.user.uid);
    if (!window || time >= window.resetAt) {
      for (const [uid, value] of windows) if (time >= value.resetAt) windows.delete(uid);
      window = { count: 0, resetAt: time + windowMs };
      windows.set(req.user.uid, window);
    }
    window.count += 1;
    if (window.count > limit) {
      res.set('Retry-After', String(Math.ceil((window.resetAt - time) / 1000)));
      return res.status(429).json({ error: 'You are sending too fast. Wait a few seconds.' });
    }
    return next();
  };
}
