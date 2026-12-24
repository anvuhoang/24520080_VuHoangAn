// Homework/Hw_1/web/src/main.tsx — React 19 root (createRoot; ReactDOM.render no longer exists) and the real services.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { createFirebaseAuthClient } from './auth/firebaseAuth.ts';
import { readWebConfig } from './env.ts';
import { createPusherSource } from './feed/realtime.ts';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Mount failed: element #root not found in index.html.');

const config = readWebConfig(import.meta.env);
// created once, outside React: their identity never changes, so the effects that use them run once
const auth = config.firebase ? createFirebaseAuthClient(config.firebase) : null;
const realtime = config.pusher ? createPusherSource(config.pusher) : null;

createRoot(container).render(
  <StrictMode>
    <App auth={auth} realtime={realtime} />
  </StrictMode>
);
