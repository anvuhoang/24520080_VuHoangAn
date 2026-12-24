// apps/web/src/webmcp/WebMcpBridge.tsx — registers the page's tools with the browser's WebMCP, if it has one, and shows the consent
// dialog. Registered once; aborting the signal on unmount unregisters every tool (React StrictMode runs this twice in development).
import { useEffect, useRef } from 'react';
import { usePetition } from '../dossier/usePetition.ts';
import { useHubState } from '../state/HubContext.tsx';
import { useConsent } from './ConsentDialog.tsx';
import { findModelContext, type ModelContextLike } from './modelContext.ts';
import { registerTools, type ToolDeps } from './tools.ts';

export default function WebMcpBridge({ context = findModelContext() }: { context?: ModelContextLike | null }) {
  const state = useHubState();
  const { sign } = usePetition();
  const { ask, dialog } = useConsent();
  // the tools are registered once but must always see the latest state and callbacks
  const latest = useRef<ToolDeps>({ snapshot: () => state, sign, consent: ask });
  useEffect(() => {
    latest.current = { snapshot: () => state, sign, consent: ask };
  });

  useEffect(() => {
    if (!context) return undefined;
    const controller = new AbortController();
    registerTools(
      context,
      { snapshot: () => latest.current.snapshot(), sign: (id) => latest.current.sign(id), consent: (q) => latest.current.consent(q) },
      controller.signal
    );
    return () => controller.abort();
  }, [context]);

  return dialog;
}
