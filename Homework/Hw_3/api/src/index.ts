// Homework/Hw_3/api/src/index.ts — start the server.
import { resolve } from 'node:path';
import { createApp } from './app.ts';
import { readConfig } from './config.ts';
import { createStore } from './store.ts';

const config = readConfig(process.env);
const app = createApp({ store: createStore(), adminToken: config.ADMIN_TOKEN, webDist: config.WEB_DIST ? resolve(config.WEB_DIST) : undefined });
app.listen(config.PORT, () => {
  process.stdout.write(`API on port ${config.PORT}${config.ADMIN_TOKEN ? '' : ' (recording results is off: ADMIN_TOKEN is not set)'}\n`);
});
