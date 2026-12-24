// packages/mcp-audit/src/server.ts — the MCP server (SDK v2, registerTool) with three typed tools:
//   scan_env_secrets    read-only  files on disk
//   audit_wcag_route    read-only  a page of a local app, in a headless browser
//   propose_a11y_patch  WRITES     repairs in one source file; the agent runs it only after a person approves
// A defect found comes back with isError: true (and the text says where). A run that could not happen (a path outside the root,
// a URL that is not allowed) is also isError: true, with the reason, so the model can correct itself.
import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { PathError } from './files.ts';
import { PatchError, proposeA11yPatch } from './patch.ts';
import { scanSecrets } from './secrets.ts';
import { UrlError } from './url.ts';
import { auditRoute, type RouteAudit } from './wcag.ts';

export const SERVER_NAME = 'web-dev-mcp';

const DirInput = z.object({ dir: z.string().min(1).max(400).default('.').describe('Folder or file to scan, relative to the project root.') });
const RouteInput = z.object({ url: z.url().max(2000).describe('The page to audit, for example http://localhost:5173/. Only pages on this machine are allowed.') });
const PatchInput = z.object({ file: z.string().min(1).max(400).describe('The .tsx or .jsx file to repair, relative to the project root.') });

const ScanOutput = z.object({
  clean: z.boolean(),
  scannedFiles: z.number().int().nonnegative(),
  findings: z.array(z.object({ file: z.string(), line: z.number().int().positive(), rule: z.string(), message: z.string() })),
});

const RouteOutput = z.object({
  clean: z.boolean(),
  url: z.string(),
  violationCount: z.number().int().nonnegative(),
  violations: z.array(z.object({ rule: z.string(), message: z.string(), role: z.string().optional(), name: z.string().optional(), level: z.number().optional() })),
});

const PatchOutput = z.object({
  file: z.string(),
  changed: z.boolean(),
  fixed: z.array(z.object({ line: z.number().int().positive(), rule: z.string(), description: z.string() })),
  skipped: z.array(z.object({ line: z.number().int().positive(), rule: z.string(), reason: z.string() })),
  diff: z.string(),
});

export interface ServerOptions {
  log?: (message: string) => void;
  // for tests: a stand-in for the browser run
  routeAuditor?: (url: string) => Promise<RouteAudit>;
}

const fail = (text: string) => ({ isError: true as const, content: [{ type: 'text' as const, text }] });

// `root` is the only folder the tools can read or write. `log` must never write to stdout: stdout carries the protocol.
export function createAuditServer(root: string, { log = (message) => process.stderr.write(`${message}\n`), routeAuditor = (url) => auditRoute(url) }: ServerOptions = {}) {
  const server = new McpServer({ name: SERVER_NAME, version: '2.0.0' });

  server.registerTool(
    'scan_env_secrets',
    {
      title: 'Scan for leaked secrets',
      description: 'Read-only. Scans files for hardcoded secrets and keys, .env files that git would commit, and dead Heroku URLs. Secret values are never returned.',
      inputSchema: DirInput,
      outputSchema: ScanOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ dir }) => {
      log(`[${SERVER_NAME}] scan_env_secrets: ${dir}`);
      try {
        const result = await scanSecrets(root, dir);
        const clean = result.findings.length === 0;
        const text = clean
          ? `scan_env_secrets: clean (${result.scannedFiles} files).`
          : `scan_env_secrets: ${result.findings.length} finding(s) in ${result.scannedFiles} files.\n` + result.findings.map((f) => `${f.file}:${f.line} [${f.rule}] ${f.message}`).join('\n');
        return { content: [{ type: 'text' as const, text }], structuredContent: { clean, ...result }, ...(clean ? {} : { isError: true as const }) };
      } catch (error) {
        log(`[${SERVER_NAME}] scan_env_secrets failed: ${(error as Error).message}`);
        return fail(`scan_env_secrets failed: ${error instanceof PathError ? error.message : 'The scan could not run.'}`);
      }
    }
  );

  server.registerTool(
    'audit_wcag_route',
    {
      title: 'Audit a page for WCAG problems',
      description: 'Read-only. Opens a page of a local app in a headless browser and checks its accessibility tree: unnamed buttons, links and form controls, images without alt, heading order, page title and language.',
      inputSchema: RouteInput,
      outputSchema: RouteOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ url }) => {
      log(`[${SERVER_NAME}] audit_wcag_route: ${url}`);
      try {
        const audit = await routeAuditor(url);
        const clean = audit.violations.length === 0;
        const text = clean
          ? `audit_wcag_route: ${audit.url} is clean.`
          : `audit_wcag_route: ${audit.violations.length} violation(s) on ${audit.url}\n` + audit.violations.map((v) => `[${v.rule}] ${v.message}`).join('\n');
        return {
          content: [{ type: 'text' as const, text }],
          structuredContent: { clean, url: audit.url, violationCount: audit.violations.length, violations: audit.violations },
          ...(clean ? {} : { isError: true as const }),
        };
      } catch (error) {
        log(`[${SERVER_NAME}] audit_wcag_route failed: ${(error as Error).message}`);
        return fail(`audit_wcag_route failed: ${error instanceof UrlError ? error.message : 'The page could not be audited.'}`);
      }
    }
  );

  server.registerTool(
    'propose_a11y_patch',
    {
      title: 'Repair accessibility problems in one file',
      description:
        'MUTATING. Repairs the clickable <div>/<span>/<a> elements of one .tsx/.jsx file (they become <button type="button">) and returns the unified diff of what changed. ' +
        'It does not invent button names or image descriptions: those are listed as skipped. A person must approve every call.',
      inputSchema: PatchInput,
      outputSchema: PatchOutput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ file }) => {
      log(`[${SERVER_NAME}] propose_a11y_patch: ${file}`);
      try {
        const result = await proposeA11yPatch(root, file);
        const text = result.changed
          ? `propose_a11y_patch: ${result.fixed.length} repair(s) written to ${result.file}; ${result.skipped.length} left for a person.\n${result.diff}`
          : `propose_a11y_patch: nothing to repair in ${result.file}; ${result.skipped.length} left for a person.`;
        return { content: [{ type: 'text' as const, text }], structuredContent: result };
      } catch (error) {
        log(`[${SERVER_NAME}] propose_a11y_patch failed: ${(error as Error).message}`);
        return fail(`propose_a11y_patch failed: ${error instanceof PathError || error instanceof PatchError ? error.message : 'The repair could not be made.'}`);
      }
    }
  );

  return server;
}
