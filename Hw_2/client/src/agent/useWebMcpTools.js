import { useEffect, useMemo, useState } from 'react';
import { buildTools, getModelContext, registerTools } from './webmcpRegistry.js';

// `deps` functions must be stable; the tools are built once and registered while the component is mounted.
export function useWebMcpTools({ api, requestConsent, stage }) {
  const tools = useMemo(() => buildTools({ api, requestConsent, stage }), [api, requestConsent, stage]);
  const [available] = useState(() => getModelContext() !== null);

  useEffect(() => {
    const modelContext = getModelContext();
    return modelContext ? registerTools(modelContext, tools) : undefined;
  }, [tools]);

  return { tools, available };
}
