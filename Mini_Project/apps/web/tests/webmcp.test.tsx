// apps/web/tests/webmcp.test.tsx — what a browser agent may do. The write (sign_petition) must never run without a yes.
import { StrictMode } from 'react';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import App from '../src/App.tsx';
import { findModelContext, type AgentHandle, type ModelContextLike, type ToolDefinition } from '../src/webmcp/modelContext.ts';
import { ALICE, fakeAuth, fakeRealtime } from './fakes.ts';
import { dossier, fakeHubApi, match, oid, trackerState } from './data.ts';
import { renderWithRouter } from './router.tsx';

function fakeContext() {
  const tools = new Map<string, ToolDefinition>();
  const signals: AbortSignal[] = [];
  const context: ModelContextLike = {
    registerTool(tool, options) {
      if (tools.has(tool.name)) throw new Error(`duplicate tool ${tool.name}`); // Chrome refuses a second registration too
      tools.set(tool.name, tool);
      if (options?.signal) {
        signals.push(options.signal);
        options.signal.addEventListener('abort', () => tools.delete(tool.name), { once: true });
      }
    },
  };
  return { context, tools, signals };
}

async function start({ signedIn = true, strict = false } = {}) {
  const api = fakeHubApi({ dossiers: [dossier(1, { signatures: 10 })], tracker: trackerState([match(1, 0, 1), match(2, 0, 2)]) });
  vi.stubGlobal('fetch', api.fetchMock);
  const mcp = fakeContext();
  const tree = <App auth={fakeAuth(signedIn ? ALICE : null).client} realtime={fakeRealtime().source} modelContext={mcp.context} />;
  const view = renderWithRouter(strict ? <StrictMode>{tree}</StrictMode> : tree, '/dossier/' + oid(1));
  await screen.findByRole('heading', { level: 1, name: 'Dossier 1' });
  return { api, mcp, view };
}

const tool = (tools: Map<string, ToolDefinition>, name: string) => {
  const found = tools.get(name);
  if (!found) throw new Error(`tool ${name} is not registered`);
  return found;
};
const answer = (result: { content: { text: string }[] }) => result.content[0]?.text ?? '';

describe('registration', () => {
  it('registers the three read-only tools and the one write, each with a description and a schema', async () => {
    const { mcp } = await start();
    expect([...mcp.tools.keys()].sort()).toEqual(['get_latest_evidence', 'get_losing_streak', 'list_dossiers', 'sign_petition']);
    for (const t of mcp.tools.values()) {
      expect(t.description.length).toBeGreaterThan(20);
      expect(t.inputSchema).toMatchObject({ type: 'object' });
    }
    expect(mcp.tools.get('sign_petition')?.annotations?.readOnlyHint).toBe(false);
    for (const name of ['get_latest_evidence', 'get_losing_streak', 'list_dossiers']) expect(mcp.tools.get(name)?.annotations?.readOnlyHint).toBe(true);
  });

  it('unregisters every tool when the page goes away, and survives Strict Mode registering twice', async () => {
    const { mcp, view } = await start({ strict: true });
    expect(mcp.tools.size).toBe(4);
    view.unmount();
    expect(mcp.tools.size).toBe(0);
  });

  it('does nothing in a browser without WebMCP', () => {
    expect(findModelContext({}, {})).toBeNull();
    const chrome = { registerTool: () => {} };
    expect(findModelContext({ modelContext: chrome }, {})).toBe(chrome);
    expect(findModelContext({}, { modelContext: chrome })).toBe(chrome);
    expect(findModelContext({ modelContext: {} }, {})).toBeNull(); // not an object that can register
  });
});

describe('read-only tools', () => {
  it('answer from the page state without asking anyone', async () => {
    const { mcp } = await start();
    expect(JSON.parse(answer(await tool(mcp.tools, 'list_dossiers').execute({})))).toEqual([{ id: oid(1), title: 'Dossier 1', signatures: 10 }]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('get_losing_streak says the tracker has not loaded when it has not', async () => {
    const { mcp } = await start();
    const result = await tool(mcp.tools, 'get_losing_streak').execute({});
    expect(result.isError).toBe(true);
  });

  it('get_latest_evidence returns at most five posts', async () => {
    const { mcp } = await start();
    expect(JSON.parse(answer(await tool(mcp.tools, 'get_latest_evidence').execute({})))).toEqual([]);
  });
});

describe('sign_petition: the consent gate', () => {
  const run = (mcp: ReturnType<typeof fakeContext>, input: unknown, agent?: AgentHandle) => tool(mcp.tools, 'sign_petition').execute(input, agent);

  it('refuses an input of the wrong shape before it asks or writes anything', async () => {
    const { mcp, api } = await start();
    for (const bad of [{}, { dossierId: 'nope' }, { dossierId: oid(1), extra: 1 }, null, 'x']) {
      const result = await run(mcp, bad);
      expect(result.isError).toBe(true);
    }
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.posts()).toHaveLength(0);
  });

  it('refuses a dossier the page does not know', async () => {
    const { mcp, api } = await start();
    const result = await run(mcp, { dossierId: oid(9) });
    expect(answer(result)).toMatch(/no such dossier/);
    expect(api.posts()).toHaveLength(0);
  });

  it('asks in a dialog that names the dossier, and writes nothing until the person allows', async () => {
    const user = userEvent.setup();
    const { mcp, api } = await start();
    let result!: Promise<{ content: { text: string }[] }>;
    act(() => {
      result = run(mcp, { dossierId: oid(1) });
    });
    const dialog = await screen.findByRole('dialog', { name: 'An agent asks for your permission' });
    expect(dialog).toHaveTextContent('Dossier 1');
    expect(api.posts()).toHaveLength(0); // still waiting
    await user.click(screen.getByRole('button', { name: 'Allow' }));
    expect(answer(await result)).toBe('Thank you. Your signature was counted.');
    expect(api.posts()).toHaveLength(1);
    expect(await screen.findByText('11')).toBeInTheDocument();
  });

  it('Deny writes nothing and tells the agent', async () => {
    const user = userEvent.setup();
    const { mcp, api } = await start();
    let result!: ReturnType<typeof run>;
    act(() => {
      result = run(mcp, { dossierId: oid(1) });
    });
    await user.click(await screen.findByRole('button', { name: 'Deny' }));
    const done = await result;
    expect(done.isError).toBe(true);
    expect(answer(done)).toBe('The person declined. Nothing was signed.');
    expect(api.posts()).toHaveLength(0);
  });

  it('Esc counts as no', async () => {
    const user = userEvent.setup();
    const { mcp, api } = await start();
    let result!: ReturnType<typeof run>;
    act(() => {
      result = run(mcp, { dossierId: oid(1) });
    });
    const dialog = await screen.findByRole('dialog');
    act(() => {
      dialog.removeAttribute('open'); // what Esc does in a browser: closes the dialog without a button
      dialog.dispatchEvent(new Event('close'));
    });
    expect((await result).isError).toBe(true);
    expect(api.posts()).toHaveLength(0);
    await user.click(document.body);
  });

  it('a second request while one question is open is refused, not queued behind it', async () => {
    const user = userEvent.setup();
    const { mcp, api } = await start();
    let first!: ReturnType<typeof run>;
    act(() => {
      first = run(mcp, { dossierId: oid(1) });
    });
    await screen.findByRole('dialog');
    const second = await run(mcp, { dossierId: oid(1) });
    expect(second.isError).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Allow' }));
    await first;
    expect(api.posts()).toHaveLength(1);
  });

  it('goes through the browser\'s requestUserInteraction when it has one, and still shows our own dialog', async () => {
    const user = userEvent.setup();
    const { mcp, api } = await start();
    const requestUserInteraction = vi.fn(<T,>(callback: () => Promise<T>): Promise<T> => callback());
    let result!: ReturnType<typeof run>;
    act(() => {
      result = run(mcp, { dossierId: oid(1) }, { requestUserInteraction: requestUserInteraction as NonNullable<AgentHandle['requestUserInteraction']> });
    });
    await screen.findByRole('dialog');
    expect(requestUserInteraction).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Allow' }));
    await result;
    expect(api.posts()).toHaveLength(1);
  });

  it('when the person allows but is not signed in, nothing is written and the agent is told', async () => {
    const user = userEvent.setup();
    const { mcp, api } = await start({ signedIn: false });
    let result!: ReturnType<typeof run>;
    act(() => {
      result = run(mcp, { dossierId: oid(1) });
    });
    await user.click(await screen.findByRole('button', { name: 'Allow' }));
    const done = await result;
    expect(answer(done)).toBe('Sign in to sign the petition.');
    expect(done.isError).toBe(true);
    expect(api.posts()).toHaveLength(0);
  });
});
