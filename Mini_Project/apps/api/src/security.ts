// apps/api/src/security.ts — strict HTTP headers for the site this server delivers.
import type { RequestHandler } from 'express';

export interface SecurityOptions {
  production: boolean;
  // origins the page may connect to, and load images and video from, besides the real services (only the local test doubles use this)
  connectExtra?: readonly string[];
}

// The page loads its own scripts and styles only. It may talk to this origin, Firebase Auth, Cloudinary (direct uploads), Pusher
// and Sentry, and show media from Cloudinary. Nothing can frame it, and no <base> or <form> can be injected to another origin.
export function contentSecurityPolicy(connectExtra: readonly string[] = []): string {
  const connect = ["'self'", 'https://identitytoolkit.googleapis.com', 'https://securetoken.googleapis.com', 'https://api.cloudinary.com', 'https://*.pusher.com', 'wss://*.pusher.com', 'https://*.ingest.sentry.io', 'https://*.ingest.de.sentry.io', 'https://*.ingest.us.sentry.io', ...connectExtra];
  // only the http(s) origins can host media; a ws:// origin cannot
  const httpOrigins = connectExtra.filter((origin) => /^https?:\/\//.test(origin));
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    ['img-src', "'self'", 'data:', 'blob:', 'https://res.cloudinary.com', ...httpOrigins].join(' '),
    ['media-src', "'self'", 'blob:', 'https://res.cloudinary.com', ...httpOrigins].join(' '),
    `connect-src ${connect.join(' ')}`,
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

export function securityHeaders({ production, connectExtra = [] }: SecurityOptions): RequestHandler {
  const csp = contentSecurityPolicy(connectExtra);
  return (_req, res, next) => {
    res.set({
      'Content-Security-Policy': csp,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'same-site',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    });
    // HSTS only where the site really is served over https: on http it would be ignored, and in tests it would be noise
    if (production) res.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    next();
  };
}
