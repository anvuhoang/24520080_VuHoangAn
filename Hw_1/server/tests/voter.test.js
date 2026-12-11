import { describe, expect, it, vi } from 'vitest';
import { createRateLimit } from '../src/middleware/rateLimit.js';
import { createVoter, verifyVoterCookie } from '../src/middleware/voter.js';

const SECRET = 'test-only-voter-secret-of-32-chars!!';

function run(middleware, { cookie, secure = false, ip = '10.0.0.1' } = {}) {
  const req = { headers: cookie ? { cookie } : {}, secure, ip };
  const res = {
    headers: {},
    statusCode: 200,
    append(name, value) { this.headers[name] = value; },
    set(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json() { return this; }
  };
  const next = vi.fn();
  middleware(req, res, next);
  return { req, res, next };
}

describe('voter cookie', () => {
  const voter = createVoter(SECRET);

  it('refuses a short or missing secret', () => {
    expect(() => createVoter('short')).toThrow(/32/);
    expect(() => createVoter(undefined)).toThrow(/32/);
  });

  it('issues an HttpOnly cookie once and gives the same fingerprint afterwards', () => {
    const first = run(voter);
    const set = first.res.headers['Set-Cookie'];
    expect(set).toMatch(/HttpOnly/);
    expect(set).toMatch(/SameSite=Lax/);
    expect(set).not.toMatch(/Secure/);
    const second = run(voter, { cookie: `theme=dark; ${set.split(';')[0]}` });
    expect(second.res.headers['Set-Cookie']).toBeUndefined();
    expect(second.req.voterHash).toBe(first.req.voterHash);
    expect(second.req.voterHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('does not depend on the address', () => {
    const cookie = run(voter).res.headers['Set-Cookie'].split(';')[0];
    expect(run(voter, { cookie, ip: '10.0.0.1' }).req.voterHash).toBe(run(voter, { cookie, ip: '192.168.1.9' }).req.voterHash);
  });

  it('replaces a forged cookie', () => {
    const forged = run(voter, { cookie: `voter=chosen-by-me.${'0'.repeat(64)}` });
    expect(forged.res.headers['Set-Cookie']).toBeDefined();
    expect(verifyVoterCookie(SECRET, 'chosen-by-me.deadbeef')).toBeNull();
  });

  it('marks the cookie Secure on HTTPS', () => {
    expect(run(voter, { secure: true }).res.headers['Set-Cookie']).toMatch(/; Secure/);
  });
});

describe('rate limit', () => {
  it('opens a new window when the old one is over', () => {
    let time = 0;
    const limit = createRateLimit({ limit: 1, windowMs: 1000, now: () => time });
    expect(run(limit).next).toHaveBeenCalled();
    expect(run(limit).res.statusCode).toBe(429);
    expect(run(limit, { ip: '10.0.0.2' }).next).toHaveBeenCalled();
    time = 1000;
    expect(run(limit).next).toHaveBeenCalled();
  });
});
