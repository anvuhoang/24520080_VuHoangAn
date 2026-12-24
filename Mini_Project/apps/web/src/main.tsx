// apps/web/src/main.tsx — React 19 root (createRoot; ReactDOM.render no longer exists) and the real services.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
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

// Sentry is a separate chunk, fetched only when a DSN is set. Errors that happen before it has loaded are not reported.
const sentry = config.sentry;
const observability = sentry ? import('./observability.ts').then((m) => (m.initObservability(sentry, window.location.origin), m)) : null;
const onError = observability ? (error: Error, info: { componentStack?: string | null }) => void observability.then((m) => m.captureError(error, info.componentStack)) : undefined;

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <App auth={auth} realtime={realtime} {...(onError ? { onError } : {})} />
    </BrowserRouter>
  </StrictMode>
);
