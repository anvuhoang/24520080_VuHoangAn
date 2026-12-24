// Homework/Hw_6/e2e/stack.ts — a production build of the web app, served by the REAL API (api/src/index.ts, unchanged), as deployed.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ADMIN_TOKEN, ORIGIN, PORT } from './env.ts';

const webDir = fileURLToPath(new URL('../web/', import.meta.url));
const apiDir = fileURLToPath(new URL('../api/', import.meta.url));
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));

const build = spawnSync(process.execPath, [vite, 'build'], { cwd: webDir, stdio: 'inherit', env: { ...process.env, VITE_SENTRY_DSN: '' } });
if (build.status !== 0) throw new Error('The web build failed.');

const api: ChildProcess = spawn(process.execPath, ['src/index.ts'], {
  cwd: apiDir,
  stdio: ['ignore', 'inherit', 'inherit'],
  env: { ...process.env, PORT: String(PORT), ADMIN_TOKEN, WEB_DIST: fileURLToPath(new URL('../web/dist', import.meta.url)) },
});
const stop = () => {
  api.kill();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

for (const deadline = Date.now() + 60_000; ; ) {
  try {
    await fetch(`${ORIGIN}/api/health`);
    break;
  } catch {
    if (Date.now() > deadline) throw new Error('The API did not start.');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}
