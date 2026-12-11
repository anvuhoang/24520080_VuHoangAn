// Exercise/Ex_3/e2e/mcp-snapshot.spec.ts — Sprint 3: audit the live feed through the Playwright MCP server (@playwright/mcp),
// the way an agent would: browser_navigate, then browser_snapshot (the accessibility tree as text).
// Runs after feed.spec.ts (same stack, one worker), so the feed has posts.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { expect, test } from '@playwright/test';
import { WEB_ORIGIN } from './env.ts';

const cli = fileURLToPath(new URL('../../node_modules/@playwright/mcp/cli.js', import.meta.url));
const outDir = fileURLToPath(new URL('../../test-results/mcp/', import.meta.url));

const textOf = (result: { content?: unknown }) => (result.content as Array<{ type: string; text?: string }>).map((c) => c.text ?? '').join('\n');

test('Playwright MCP snapshot of the feed: every control has a role and a name', async () => {
  mkdirSync(outDir, { recursive: true });
  const client = new Client({ name: 'mcp-snapshot', version: '1.0.0' });
  await client.connect(
    // "chrome": the installed Google Chrome (GitHub's ubuntu runners have it), so it does not depend on the browser
    // build that @playwright/mcp's own Playwright version would expect
    new StdioClientTransport({ command: process.execPath, args: [cli, '--headless', '--isolated', '--browser', 'chrome', '--output-dir', outDir], stderr: 'ignore' })
  );
  try {
    await client.callTool({ name: 'browser_navigate', arguments: { url: WEB_ORIGIN } });
    await client.callTool({ name: 'browser_wait_for', arguments: { text: 'Like' } });
    const result = await client.callTool({ name: 'browser_snapshot', arguments: {} });
    expect(result.isError).toBeFalsy();
    const snapshot = textOf(result);
    writeFileSync(`${outDir}snapshot.md`, snapshot, 'utf8');

    expect(snapshot).toContain('heading "#JusticeForHimassTanVuu" [level=1]');
    expect(snapshot).toMatch(/button "Like evidence by [^"]+"/);
    expect(snapshot).toMatch(/button "Verify evidence by [^"]+"/);
    expect(snapshot).toMatch(/button "Share evidence by [^"]+"/);
    expect(snapshot).toContain('button "Sign in"');
    // a control without a name appears in the tree as `- button [ref=…]` with no quoted text
    const unnamed = snapshot.split('\n').filter((line) => /^\s*- (button|link|textbox|checkbox|combobox)(?!\s+")/.test(line));
    expect(unnamed).toEqual([]);
  } finally {
    await client.callTool({ name: 'browser_close', arguments: {} }).catch(() => undefined);
    await client.close();
  }
});
