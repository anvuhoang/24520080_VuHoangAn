// Exercise/Ex_2/tests/protocol.test.ts — the server spoken to as a host would: a real MCP client over stdio.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuditServer } from '../src/server.ts';
import { ASSIGNED, BAD_COMPONENT, GOOD_COMPONENT, makeProject, removeProject } from './fixtures.ts';

const ENTRY = fileURLToPath(new URL('../src/index.ts', import.meta.url));
let root: string;
let client: Client;
const stderr: string[] = [];

beforeAll(async () => {
  root = await makeProject({ 'bad/Bad.tsx': BAD_COMPONENT, 'bad/config.ts': ASSIGNED, 'good/Good.tsx': GOOD_COMPONENT });
  const transport = new StdioClientTransport({ command: process.execPath, args: [ENTRY, root], stderr: 'pipe' });
  transport.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk.toString()));
  client = new Client({ name: 'test-host', version: '1.0.0' });
  await client.connect(transport);
}, 60_000);

afterAll(async () => {
  await client.close();
  await removeProject(root);
});

const call = (name: string, dir?: string) => client.callTool({ name, arguments: dir === undefined ? {} : { dir } });
const textOf = (result: { content?: unknown }) => (result.content as Array<{ text: string }>)[0]!.text;

describe('over stdio', () => {
  it('lists two read-only tools with input and output schemas', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['audit_wcag_buttons', 'check_env_leaks']);
    for (const t of tools) {
      expect(t.inputSchema).toMatchObject({ type: 'object' });
      expect(t.outputSchema).toMatchObject({ type: 'object' });
      expect(t.annotations?.readOnlyHint).toBe(true);
    }
  });

  it('reports a planted secret with isError and structuredContent', async () => {
    const result = await call('check_env_leaks', 'bad');
    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({ clean: false, findings: [{ file: 'bad/config.ts', line: 1, rule: 'hardcoded-secret' }] });
    expect(JSON.stringify(result)).not.toContain('Zx9Qm2Lp7Rt4Vb8N');
  });

  it('reports a planted clickable div and unnamed button with isError', async () => {
    const result = await call('audit_wcag_buttons', 'bad');
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/bad\/Bad\.tsx:4 \[clickable-non-button\]/);
    expect(textOf(result)).toMatch(/unnamed-button/);
  });

  it('answers a clean folder without isError, with clean: true', async () => {
    const result = await call('audit_wcag_buttons', 'good');
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ clean: true, scannedFiles: 1, findings: [] });
  });

  it('answers a path outside the project with isError and a reason the model can act on, and stays up', async () => {
    const result = await call('check_env_leaks', '../..');
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/outside the project root/);
    expect((await call('audit_wcag_buttons', 'good')).isError).toBeFalsy();
  });

  it('refuses arguments of the wrong type', async () => {
    const result = await client.callTool({ name: 'check_env_leaks', arguments: { dir: 42 } }).catch((error: Error) => ({ isError: true, content: [{ type: 'text', text: error.message }] }));
    expect(result.isError).toBe(true);
  });

  it('logs to stderr', () => {
    expect(stderr.join('')).toMatch(/ready on stdio/);
    expect(stderr.join('')).toMatch(/check_env_leaks: bad/);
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
    send({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'check_env_leaks', arguments: { dir: 'bad' } } });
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
  it('tells the model only that the scan could not run; the library message goes to the log', async () => {
    const logged: string[] = [];
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await createAuditServer(`${root}/no-such-root`, (message) => logged.push(message)).connect(serverSide);
    const host = new Client({ name: 'test-host', version: '1.0.0' });
    await host.connect(clientSide);
    const result = await host.callTool({ name: 'check_env_leaks', arguments: {} });
    await host.close();
    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe('check_env_leaks failed: The scan could not run.');
    expect(logged.join(' ')).toContain('ENOENT');
  });
});
