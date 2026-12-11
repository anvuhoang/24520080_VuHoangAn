// Who is voting, without an account: a random id that the SERVER issues in a signed, HttpOnly cookie.
// The deck hashes req.ip + req.user.uid. The IP is left out here on purpose: with it, the same person gets a new
// fingerprint, and a second vote, each time the address changes. The limit of this design is in the audit.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const COOKIE = 'voter';
const ONE_YEAR_S = 365 * 24 * 60 * 60;

const hmac = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');

function readCookie(header, name) {
  for (const part of String(header ?? '').split(';')) {
    const [key, ...rest] = part.split('=');
    if (key.trim() === name) return rest.join('=').trim();
  }
  return '';
}

export function verifyVoterCookie(secret, value) {
  const [id, signature] = String(value).split('.');
  if (!id || !signature) return null;
  const expected = Buffer.from(hmac(secret, `cookie:${id}`));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : null;
}

export function createVoter(secret) {
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new Error('VOTER_SECRET must have at least 32 characters');
  }
  return function voter(req, res, next) {
    let id = verifyVoterCookie(secret, readCookie(req.headers.cookie, COOKIE));
    if (!id) {
      id = randomUUID();
      const flags = `Path=/api; Max-Age=${ONE_YEAR_S}; HttpOnly; SameSite=Lax${req.secure ? '; Secure' : ''}`;
      res.append('Set-Cookie', `${COOKIE}=${id}.${hmac(secret, `cookie:${id}`)}; ${flags}`);
    }
    req.voterHash = hmac(secret, `voter:${id}`);
    next();
  };
}
