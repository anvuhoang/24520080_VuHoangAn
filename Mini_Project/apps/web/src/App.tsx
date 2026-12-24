// apps/web/src/App.tsx — the routes. The outside world (authentication, live events, WebMCP) comes in as props, so tests give fakes.
// The router itself (BrowserRouter / MemoryRouter) is supplied by the caller.
import { Route, Routes } from 'react-router';
import type { ErrorInfo } from 'react';
import type { AuthClient } from './auth/authClient.ts';
import DossierPage from './dossier/DossierPage.tsx';
import DossiersPage from './dossier/DossiersPage.tsx';
import ErrorBoundary from './ErrorBoundary.tsx';
import type { RealtimeSource } from './feed/realtime.ts';
import Layout from './layout/Layout.tsx';
import EvidencePage from './pages/EvidencePage.tsx';
import ReelsPage from './reels/ReelsPage.tsx';
import { SessionProvider } from './session/SessionContext.tsx';
import { HubProvider } from './state/HubContext.tsx';
import TrackerPage from './tracker/TrackerPage.tsx';
import type { ModelContextLike } from './webmcp/modelContext.ts';
import WebMcpBridge from './webmcp/WebMcpBridge.tsx';

export interface AppProps {
  auth: AuthClient | null;
  realtime: RealtimeSource | null;
  onError?: (error: Error, info: ErrorInfo) => void;
  // undefined: look the browser's WebMCP up; null: none (tests)
  modelContext?: ModelContextLike | null;
}

export default function App({ auth, realtime, onError, modelContext }: AppProps) {
  return (
    <ErrorBoundary {...(onError ? { onError } : {})}>
      <SessionProvider auth={auth}>
        <HubProvider realtime={realtime}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<EvidencePage />} />
              <Route path="reels" element={<ReelsPage />} />
              <Route path="dossiers" element={<DossiersPage />} />
              <Route path="dossier/:id" element={<DossierPage />} />
              <Route path="tracker" element={<TrackerPage />} />
              <Route path="*" element={<p role="alert">This page does not exist.</p>} />
            </Route>
          </Routes>
          <WebMcpBridge {...(modelContext !== undefined ? { context: modelContext } : {})} />
        </HubProvider>
      </SessionProvider>
    </ErrorBoundary>
  );
}
