// The three WebMCP tools (slide 31), written for the CURRENT API: document.modelContext, unregistration through an
// AbortSignal, and annotations. The page itself asks for consent; it does not rely on the agent to do it.
import { compareTimeline, createCallLimit, draftAppeal, queryTelemetry } from './actions.js';
import { AppealInput, ReelInput, toInputSchema } from './schemas.js';

export function getModelContext(doc = globalThis.document, nav = globalThis.navigator) {
  const context = doc?.modelContext ?? nav?.modelContext; // the second is the old place, gone since Chrome 152
  return typeof context?.registerTool === 'function' ? context : null;
}

// A rejected execute() reaches the agent as "OperationError: Tool execution failed", without the reason (seen in
// Edge 158). So a refusal is RETURNED, as data the agent can read and act on. An aborted call still rejects.
const reporting = (run) => async (input, options) => {
  try {
    return await run(input, options);
  } catch (error) {
    if (options?.signal?.aborted) throw error;
    return { error: error.message };
  }
};

export function buildTools(deps) {
  const spend = createCallLimit(deps.limit);
  return [
    {
      name: 'queryEvidenceTelemetry',
      title: 'Query evidence telemetry',
      description: 'Returns fps, vertical recoil, sync offset and frame delta of one clip (illustrative data).',
      inputSchema: toInputSchema(ReelInput),
      annotations: { readOnlyHint: true },
      execute: reporting(async (input, options) => {
        spend();
        return queryTelemetry(deps, input, { signal: options?.signal });
      })
    },
    {
      name: 'compareBanTimeline',
      title: 'Compare ban timeline',
      description: 'Compares the recording time of a clip with the flag and ban times of the server log.',
      inputSchema: toInputSchema(ReelInput),
      annotations: { readOnlyHint: true },
      execute: reporting(async (input, options) => {
        spend();
        return compareTimeline(deps, input, { signal: options?.signal });
      })
    },
    {
      name: 'draftCommunityAppeal',
      title: 'Draft a community appeal',
      description:
        'Stages an appeal draft in the page after the visitor confirms it. Sends and publishes nothing. Telemetry numbers come from the server.',
      inputSchema: toInputSchema(AppealInput),
      annotations: { readOnlyHint: false, consequentialHint: true },
      execute: reporting((input, options) => draftAppeal(deps, input, { signal: options?.signal, source: 'agent' }))
    }
  ];
}

// Registers the tools and returns the function that removes them again.
export function registerTools(modelContext, tools, onError = console.error) {
  const controller = new AbortController();
  for (const tool of tools) {
    try {
      Promise.resolve(modelContext.registerTool(tool, { signal: controller.signal })).catch((error) => {
        if (!controller.signal.aborted) onError(error);
      });
    } catch (error) {
      onError(error);
    }
  }
  return () => {
    controller.abort();
    // implementations before Chrome 148 ignore the signal and need the old call
    for (const tool of tools) modelContext.unregisterTool?.(tool.name);
  };
}
