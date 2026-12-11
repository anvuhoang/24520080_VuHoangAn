// A small fixed-window limit per address, kept in memory (one server process). It bounds the one thing a signed cookie
// cannot stop: a script that throws the cookie away and signs again.
export function createRateLimit({ limit, windowMs, now = Date.now }) {
  const windows = new Map();
  return function rateLimit(req, res, next) {
    const time = now();
    const key = req.ip;
    let window = windows.get(key);
    if (!window || time >= window.resetAt) {
      for (const [other, value] of windows) if (time >= value.resetAt) windows.delete(other);
      window = { count: 0, resetAt: time + windowMs };
      windows.set(key, window);
    }
    window.count += 1;
    if (window.count > limit) {
      res.set('Retry-After', String(Math.ceil((window.resetAt - time) / 1000)));
      return res.status(429).json({ error: 'Too many signatures from this address. Try again later.' });
    }
    return next();
  };
}
