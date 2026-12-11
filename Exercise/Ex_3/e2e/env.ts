// Exercise/Ex_3/e2e/env.ts — ports and the made-up credentials of the local test stack. None of these opens anything real.
export const PORTS = { web: 4173, api: 3006, mongo: 27117, storage: 4569, pusher: 6001, auth: 9099 } as const;
export const WEB_ORIGIN = `http://127.0.0.1:${PORTS.web}`;
export const PROJECT_ID = 'demo-lab6'; // "demo-" projects exist only in the Firebase emulators

export const STORAGE = { bucket: 'evidence', accessKeyId: 'e2e-access-key', secretAccessKey: 'e2e-storage-secret-never-in-the-bundle' };
export const PUSHER = { appId: '1001', key: 'e2e-public-key', secret: 'e2e-pusher-secret-never-in-the-bundle' };
