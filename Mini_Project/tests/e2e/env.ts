// tests/e2e/env.ts — ports and the made-up credentials of the local test stack. None of these opens anything real.
// The page is served BY THE API (one origin), exactly as in production, so the Content-Security-Policy is really in force.
export const PORTS = { api: 4173, mongo: 27117, cloudinary: 4569, pusher: 6001, auth: 9099 } as const;
export const WEB_ORIGIN = `http://127.0.0.1:${PORTS.api}`;
export const PROJECT_ID = 'demo-lab6'; // "demo-" projects exist only in the Firebase emulators

export const CLOUDINARY = { cloudName: 'demo-lab6', apiKey: '123456789012345', apiSecret: 'e2e-cloudinary-secret-never-in-the-bundle' };
export const PUSHER = { appId: '1001', key: 'e2e-public-key', secret: 'e2e-pusher-secret-never-in-the-bundle' };

// An administrator of the test stack. The stack creates this account in the Auth emulator and puts its uid in ADMIN_UIDS.
export const ADMIN = { email: 'admin@example.com', password: 'admin horse battery' };

// What the page may talk to besides its own origin: the three local doubles (the real services are in the default policy).
export const CSP_EXTRA = [`http://127.0.0.1:${PORTS.auth}`, `http://127.0.0.1:${PORTS.cloudinary}`, `ws://127.0.0.1:${PORTS.pusher}`, `http://127.0.0.1:${PORTS.pusher}`];
