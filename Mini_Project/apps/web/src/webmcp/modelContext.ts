// apps/web/src/webmcp/modelContext.ts — the small part of the WebMCP API this app uses, and the lookup of the browser's object.
// Chrome exposes it as document.modelContext; the 2025 W3C draft as navigator.modelContext. Both are tried; if neither exists
// (most browsers today) nothing is registered and the page works exactly the same.

export interface ToolResult {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
}

// What the browser passes to execute() as its second argument in the draft: it can ask the person for confirmation.
export interface AgentHandle {
  requestUserInteraction?: <T>(callback: () => Promise<T>) => Promise<T>;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean };
  execute(input: unknown, agent?: AgentHandle): Promise<ToolResult>;
}

export interface ModelContextLike {
  registerTool(tool: ToolDefinition, options?: { signal?: AbortSignal }): unknown;
}

export function findModelContext(doc: object = document, nav: object = navigator): ModelContextLike | null {
  const candidate = (doc as { modelContext?: unknown }).modelContext ?? (nav as { modelContext?: unknown }).modelContext;
  return candidate && typeof (candidate as ModelContextLike).registerTool === 'function' ? (candidate as ModelContextLike) : null;
}

export const text = (value: string, isError = false): ToolResult => ({ content: [{ type: 'text', text: value }], ...(isError ? { isError } : {}) });
