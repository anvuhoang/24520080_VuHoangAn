// Homework/Hw_6/web/src/main.tsx — React 19 root (createRoot).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { readWebEnv } from './env.ts';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Mount failed: element #root not found in index.html.');

// Sentry is a large library: it is fetched only when a DSN is set, after the page is shown, so it never delays the first paint.
const env = readWebEnv(import.meta.env);
if (env.VITE_SENTRY_DSN) void import('./observability.ts').then(({ initObservability }) => initObservability(env, window.location.origin));

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>
);
