// scripts/self-audit.ts — speak to our own server as an MCP host would (stdio), and check three things:
//   1. it offers exactly the three tools, with the annotations the brief asks for
//   2. scan_env_secrets finds no secret in this homework's own sources
//   3. propose_a11y_patch is the only tool that is not read-only
//   npm run audit            (from Mini_Project/)
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const server = fileURLToPath(new URL('../packages/mcp-audit/src/index.ts', import.meta.url));
const root = fileURLToPath(new URL('../', import.meta.url));

const client = new Client({ name: 'self-audit', version: '1.0.0' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [server, root], stderr: 'ignore' }));

let failed = false;
const fail = (message: string) => {
  process.stdout.write(`FAIL ${message}\n`);
  failed = true;
};

const { tools } = await client.listTools();
const expected: Record<string, boolean> = { scan_env_secrets: true, audit_wcag_route: true, propose_a11y_patch: false };
const names = tools.map((t) => t.name).sort();
if (names.join() !== Object.keys(expected).sort().join()) fail(`tools offered: ${names.join(', ')}`);
for (const tool of tools) {
  if (tool.annotations?.readOnlyHint !== expected[tool.name]) fail(`${tool.name}: readOnlyHint is ${String(tool.annotations?.readOnlyHint)}`);
  else process.stdout.write(`ok   ${tool.name} readOnlyHint=${String(tool.annotations?.readOnlyHint)}\n`);
}

for (const dir of ['packages/mcp-audit/src', 'packages/contracts/src', 'apps/api/src', 'apps/web/src', 'scripts']) {
  const result = await client.callTool({ name: 'scan_env_secrets', arguments: { dir } });
  const text = (result.content as Array<{ text: string }>)[0]?.text ?? '';
  process.stdout.write(`${dir}: ${text}\n`);
  if (result.isError) fail(`${dir}: scan_env_secrets reported a problem`);
}
await client.close();
process.exit(failed ? 1 : 0);
