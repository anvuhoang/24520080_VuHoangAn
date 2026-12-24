// packages/mcp-audit/tests/protocol.test.ts — the server spoken to as a host would: a real MCP client over stdio.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuditServer } from '../src/server.ts';
import { ASSIGNED, BAD_COMPONENT, GOOD_COMPONENT, makeProject, removeProject } from './fixtures.ts';
import { servePages, type Pages } from './pages.ts';

const ENTRY = fileURLToPath(new URL('../src/index.ts', import.meta.url));
let root: string;
let client: Client;
let pages: Pages;
const stderr: string[] = [];

beforeAll(async () => {
  root = await makeProject({ 'bad/Bad.tsx': BAD_COMPONENT, 'bad/config.ts': ASSIGNED, 'good/Good.tsx': GOOD_COMPONENT });
  pages = await servePages();
  const transport = new StdioClientTransport({ command: process.execPath, args: [ENTRY, root], stderr: 'pipe' });
  transport.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk.toString()));
  client = new Client({ name: 'test-host', version: '1.0.0' });
  await client.connect(transport);
}, 60_000);

afterAll(async () => {
  await client.close();
  await pages.close();
  await removeProject(root);
});

const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });
const textOf = (result: { content?: unknown }) => (result.content as Array<{ text: string }>)[0]!.text;

describe('the tools', () => {
  it('lists exactly three tools, each with an input and an output schema', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['audit_wcag_route', 'propose_a11y_patch', 'scan_env_secrets']);
    for (const t of tools) {
      expect(t.inputSchema).toMatchObject({ type: 'object' });
      expect(t.outputSchema).toMatchObject({ type: 'object' });
      expect(t.description?.length).toBeGreaterThan(20);
    }
  });

  it('declares the permissions: two read-only tools, and one that writes and is not marked read-only', async () => {
    const { tools } = await client.listTools();
    const hint = (name: string) => tools.find((t) => t.name === name)?.annotations;
    expect(hint('scan_env_secrets')).toMatchObject({ readOnlyHint: true, openWorldHint: false });
    expect(hint('audit_wcag_route')).toMatchObject({ readOnlyHint: true, openWorldHint: false });
    expect(hint('propose_a11y_patch')).toMatchObject({ readOnlyHint: false, destructiveHint: false, idempotentHint: true });
    expect(tools.find((t) => t.name === 'propose_a11y_patch')?.description).toMatch(/MUTATING/);
  });
});

describe('scan_env_secrets', () => {
  it('reports a planted secret with isError and structuredContent, and never the secret itself', async () => {
    const result = await call('scan_env_secrets', { dir: 'bad' });
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ clean: false, findings: [{ file: 'bad/config.ts', line: 1, rule: 'hardcoded-secret' }] });
    expect(JSON.stringify(result)).not.toContain('Zx9Qm2Lp7Rt4Vb8N');
  });

  it('answers a clean folder without isError', async () => {
    const result = await call('scan_env_secrets', { dir: 'good' });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ clean: true, scannedFiles: 1, findings: [] });
  });

  it('answers a path outside the project with isError and a reason the model can act on, and stays up', async () => {
    const result = await call('scan_env_secrets', { dir: '../..' });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/outside the project root/);
    expect((await call('scan_env_secrets', { dir: 'good' })).isError).toBeFalsy();
  });

  it('refuses arguments of the wrong type', async () => {
    const result = await client.callTool({ name: 'scan_env_secrets', arguments: { dir: 42 } }).catch((error: Error) => ({ isError: true, content: [{ type: 'text', text: error.message }] }));
    expect(result.isError).toBe(true);
  });
});

describe('audit_wcag_route', () => {
  it('reports the violations of a bad page with isError, violationCount and violations', async () => {
    const result = await call('audit_wcag_route', { url: `${pages.origin}/bad` });
    expect(result.isError).toBe(true);
    const content = result.structuredContent as { clean: boolean; violationCount: number; violations: Array<{ rule: string }> };
    expect(content.clean).toBe(false);
    expect(content.violationCount).toBe(content.violations.length);
    expect(content.violations.map((v) => v.rule)).toContain('unnamed-button');
    expect(textOf(result)).toMatch(/\[unnamed-button\]/);
  });

  it('answers a good page without isError', async () => {
    const result = await call('audit_wcag_route', { url: `${pages.origin}/good` });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({ clean: true, violationCount: 0, violations: [] });
  });

  it('refuses a page that is not on this machine, with the reason', async () => {
    const result = await call('audit_wcag_route', { url: 'http://169.254.169.254/latest/meta-data/' });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/not allowed/);
  });

  it('refuses text that is not a URL', async () => {
    const result = await client.callTool({ name: 'audit_wcag_route', arguments: { url: 'localhost' } }).catch((error: Error) => ({ isError: true, content: [{ type: 'text', text: error.message }] }));
    expect(result.isError).toBe(true);
  });
});

describe('propose_a11y_patch', () => {
  it('repairs the clickable div, returns the diff and the skipped list, and writes the file', async () => {
    const result = await call('propose_a11y_patch', { file: 'bad/Bad.tsx' });
    expect(result.isError).toBeFalsy();
    const content = result.structuredContent as { changed: boolean; fixed: unknown[]; skipped: Array<{ rule: string }>; diff: string };
    expect(content.changed).toBe(true);
    expect(content.fixed).toHaveLength(1);
    expect(content.skipped.map((s) => s.rule)).toEqual(['unnamed-button', 'img-without-alt']);
    expect(content.diff).toContain('+++ b/bad/Bad.tsx');
    expect(await readFile(join(root, 'bad/Bad.tsx'), 'utf8')).toContain('<button type="button" className="post__option"');
  });

  it('refuses a file outside the project and a file that is not JSX, with isError', async () => {
    expect((await call('propose_a11y_patch', { file: '../outside.tsx' })).isError).toBe(true);
    const notJsx = await call('propose_a11y_patch', { file: 'bad/config.ts' });
    expect(notJsx.isError).toBe(true);
    expect(textOf(notJsx)).toMatch(/Only \.tsx and \.jsx/);
  });

  it('does not take any text from the model: the input holds a path and nothing else', async () => {
    const { tools } = await client.listTools();
    const schema = tools.find((t) => t.name === 'propose_a11y_patch')?.inputSchema as { properties: Record<string, unknown> };
    expect(Object.keys(schema.properties)).toEqual(['file']);
  });
});

describe('the log', () => {
  it('goes to stderr', () => {
    expect(stderr.join('')).toMatch(/ready on stdio/);
    expect(stderr.join('')).toMatch(/scan_env_secrets: bad/);
  });
});

describe('stdout discipline', () => {
  it('writes only JSON-RPC frames to stdout, one per line', async () => {
    const child = spawn(process.execPath, [ENTRY, root], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()));
    const send = (message: object) => child.stdin.write(`${JSON.stringify(message)}\n`);
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'raw', version: '1' } } });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'scan_env_secrets', arguments: { dir: 'bad' } } });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no answer; stdout so far: ${out}`)), 15_000);
      child.stdout.on('data', () => {
        if (out.includes('"id":2')) {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    child.kill();
    const lines = out.split('\n').filter((line) => line.trim() !== '');
    expect(lines.length).toBeGreaterThanOrEqual(2);
    for (const line of lines) expect(JSON.parse(line)).toMatchObject({ jsonrpc: '2.0' });
  }, 30_000);
});

describe('an unexpected failure', () => {
  const host = async (server: ReturnType<typeof createAuditServer>) => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    const connected = new Client({ name: 'test-host', version: '1.0.0' });
    await connected.connect(clientSide);
    return connected;
  };

  it('tells the model only that the scan could not run; the library message goes to the log', async () => {
    const logged: string[] = [];
    const connected = await host(createAuditServer(`${root}/no-such-root`, { log: (message) => logged.push(message) }));
    const result = await connected.callTool({ name: 'scan_env_secrets', arguments: {} });
    await connected.close();
    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe('scan_env_secrets failed: The scan could not run.');
    expect(logged.join(' ')).toContain('ENOENT');
  });

  it('tells the model only that the page could not be audited when the browser fails', async () => {
    const logged: string[] = [];
    const connected = await host(
      createAuditServer(root, { log: (message) => logged.push(message), routeAuditor: async () => { throw new Error('browserType.launch: Executable doesn\'t exist at C:\\secret\\path\\chrome.exe'); } })
    );
    const result = await connected.callTool({ name: 'audit_wcag_route', arguments: { url: 'http://localhost:5173/' } });
    await connected.close();
    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe('audit_wcag_route failed: The page could not be audited.');
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(logged.join(' ')).toContain('Executable');
  });
});
