// Exercise/Ex_2/scripts/self-audit.ts — run both tools on this exercise, as an MCP host would (stdio).
//   npm run audit            (from Exercise/)
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const server = fileURLToPath(new URL('../src/index.ts', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));

const client = new Client({ name: 'self-audit', version: '1.0.0' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [server, root], stderr: 'ignore' }));

let failed = false;
const checks = [
  { name: 'check_env_leaks', dir: 'Ex_0/src' },
  { name: 'check_env_leaks', dir: 'Ex_1' },
  { name: 'check_env_leaks', dir: 'shared/contracts' },
  { name: 'check_env_leaks', dir: 'Ex_2/src' },
  { name: 'audit_wcag_buttons', dir: 'Ex_0/src' },
];
for (const { name, dir } of checks) {
  const result = await client.callTool({ name, arguments: { dir } });
  const text = (result.content as Array<{ text: string }>)[0]?.text ?? '';
  process.stdout.write(`${dir}: ${text}\n`);
  if (result.isError) failed = true;
}
await client.close();
process.exit(failed ? 1 : 0);
