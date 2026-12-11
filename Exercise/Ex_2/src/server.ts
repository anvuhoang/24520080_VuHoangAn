// Exercise/Ex_2/src/server.ts — the MCP server (SDK v2, registerTool) with two read-only audit tools.
// The sprint asks that a detected defect comes back with isError: true. A clean run does not set it. A run that could
// not happen (wrong path) is also isError: true, with the reason in the text, so the model can correct itself.
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { auditButtons } from './buttons.ts';
import { PathError } from './files.ts';
import { scanSecrets, type ScanResult } from './secrets.ts';

export const SERVER_NAME = 'mcp-audit-server';

const InputSchema = z.object({
  dir: z.string().min(1).max(400).default('.').describe('Folder or file to scan, relative to the project root.'),
});

const OutputSchema = z.object({
  clean: z.boolean(),
  scannedFiles: z.number().int().nonnegative(),
  findings: z.array(z.object({ file: z.string(), line: z.number().int().positive(), rule: z.string(), message: z.string() })),
});

type Scanner = (root: string, directory: string) => Promise<ScanResult>;

async function runScan(scanner: Scanner, root: string, directory: string, label: string, log: (message: string) => void) {
  log(`[${SERVER_NAME}] ${label}: ${directory}`);
  try {
    const result = await scanner(root, directory);
    const structuredContent = { clean: result.findings.length === 0, ...result };
    const text = structuredContent.clean
      ? `${label}: clean (${result.scannedFiles} files).`
      : `${label}: ${result.findings.length} finding(s) in ${result.scannedFiles} files.\n` +
        result.findings.map((f) => `${f.file}:${f.line} [${f.rule}] ${f.message}`).join('\n');
    return { content: [{ type: 'text' as const, text }], structuredContent, ...(structuredContent.clean ? {} : { isError: true as const }) };
  } catch (error) {
    const reason = error instanceof PathError ? error.message : 'The scan could not run.';
    log(`[${SERVER_NAME}] ${label} failed: ${(error as Error).message}`);
    return { isError: true as const, content: [{ type: 'text' as const, text: `${label} failed: ${reason}` }] };
  }
}

// `root` is the only folder the tools can read. `log` must never write to stdout: stdout carries the protocol.
export function createAuditServer(root: string, log: (message: string) => void = (message) => process.stderr.write(`${message}\n`)) {
  const server = new McpServer({ name: SERVER_NAME, version: '2.0.0' });
  const readOnly = { readOnlyHint: true, openWorldHint: false };

  server.registerTool(
    'check_env_leaks',
    {
      title: 'Check for leaked secrets',
      description: 'Scans files for hardcoded secrets and keys, .env files that git would commit, and dead Heroku URLs. Secret values are never returned.',
      inputSchema: InputSchema,
      outputSchema: OutputSchema,
      annotations: readOnly,
    },
    async ({ dir }) => runScan(scanSecrets, root, dir, 'check_env_leaks', log)
  );

  server.registerTool(
    'audit_wcag_buttons',
    {
      title: 'Audit buttons for accessibility',
      description: 'Reads TSX/JSX and reports clickable elements that are not buttons, buttons without a name, and images without alt.',
      inputSchema: InputSchema,
      outputSchema: OutputSchema,
      annotations: readOnly,
    },
    async ({ dir }) => runScan(auditButtons, root, dir, 'audit_wcag_buttons', log)
  );

  return server;
}
