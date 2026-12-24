// Homework/Hw_6/api/tests/api.test.ts — the API over real HTTP on a random port.
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { StateSchema } from '@hw6/contracts/api';
import { losingStreak, relegationGap } from '@hw6/contracts/football';
import { createApp } from '../src/app.ts';
import { readConfig } from '../src/config.ts';
import { createStore, type Store } from '../src/store.ts';

const TOKEN = 'a-test-token-of-16+chars';
let server: Server;
let base: string;
let store: Store;
let current: ReturnType<typeof createApp>;

beforeAll(async () => {
  store = createStore(() => new Date('2026-03-23T10:00:00Z'));
});
beforeEach(async () => {
  if (server) await new Promise((r) => server.close(r));
  store = createStore(() => new Date('2026-03-23T10:00:00Z'));
  current = createApp({ store, adminToken: TOKEN });
  server = current.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise((r) => server.close(r));
});

const post = (path: string, body: unknown, token?: string) =>
  fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const MATCH = { date: '2026-03-29', opponent: 'Eastbridge', home: true, goalsFor: 0, goalsAgainst: 2 };

describe('GET /api/state', () => {
  it('returns a state that the shared schema accepts, with a streak of 2 and the gap to the team second from the bottom', async () => {
    const state = StateSchema.parse(await (await fetch(`${base}/api/state`)).json());
    expect(losingStreak(state.matches)).toBe(2);
    expect(relegationGap(state.standings)).toMatchObject({ rival: 'Eastbridge' });
  });
  it('does not expose a header that names the framework', async () => {
    expect((await fetch(`${base}/api/state`)).headers.get('x-powered-by')).toBeNull();
  });
});

describe('POST /api/matches', () => {
  it('is 401 without a token, and with a wrong one', async () => {
    expect((await post('/api/matches', MATCH)).status).toBe(401);
    expect((await post('/api/matches', MATCH, 'x'.repeat(TOKEN.length))).status).toBe(401);
    expect((await post('/api/matches', MATCH, 'short')).status).toBe(401);
  });
  it('is 503 when no admin token is configured, even if a header is sent', async () => {
    await new Promise((r) => server.close(r));
    server = createApp({ store: createStore() }).listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    expect((await post('/api/matches', MATCH, TOKEN)).status).toBe(503);
  });
  it('records a defeat: the streak grows to 3 and the table changes', async () => {
    const response = await post('/api/matches', MATCH, TOKEN);
    expect(response.status).toBe(201);
    const state = StateSchema.parse(await (await fetch(`${base}/api/state`)).json());
    expect(losingStreak(state.matches)).toBe(3);
    expect(state.standings.find((r) => r.team === 'Eastbridge')?.played).toBe(21);
  });
  it('a win ends the streak', async () => {
    await post('/api/matches', { ...MATCH, goalsFor: 3, goalsAgainst: 0 }, TOKEN);
    const state = StateSchema.parse(await (await fetch(`${base}/api/state`)).json());
    expect(losingStreak(state.matches)).toBe(0);
  });
  it('is 400 for an invalid body, an unknown opponent, and broken JSON, and stores nothing', async () => {
    const before = store.state().matches.length;
    expect((await post('/api/matches', { ...MATCH, goalsFor: -1 }, TOKEN)).status).toBe(400);
    expect((await post('/api/matches', { ...MATCH, extra: true }, TOKEN)).status).toBe(400);
    const unknown = await post('/api/matches', { ...MATCH, opponent: 'Nobody FC' }, TOKEN);
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toEqual({ error: 'The opponent is not in the league.' });
    expect((await post('/api/matches', '{"date":', TOKEN)).status).toBe(400);
    expect((await post('/api/matches', { ...MATCH, opponent: 'Man Dan FC' }, TOKEN)).status).toBe(400);
    expect(store.state().matches.length).toBe(before);
  });
});

describe('POST /api/reactions', () => {
  const reaction = { matchId: 4, author: 'Ân', text: 'Still proud.', emoji: '😢' };
  it('creates a reaction for an existing match, and it appears in the state', async () => {
    const response = await post('/api/reactions', reaction);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ id: 1, createdAt: '2026-03-23T10:00:00.000Z', text: 'Still proud.' });
    expect(store.state().reactions).toHaveLength(1);
  });
  it('is 404 for a match that does not exist and 400 for an invalid reaction', async () => {
    expect((await post('/api/reactions', { ...reaction, matchId: 99 })).status).toBe(404);
    expect((await post('/api/reactions', { ...reaction, text: '' })).status).toBe(400);
    expect((await post('/api/reactions', { ...reaction, text: 'x'.repeat(141) })).status).toBe(400);
    expect((await post('/api/reactions', { ...reaction, emoji: 'x' })).status).toBe(400);
  });
  it('stores a script as plain text (React escapes it; the API never builds HTML)', async () => {
    await post('/api/reactions', { ...reaction, text: '<img src=x onerror=alert(1)>' });
    expect(store.state().reactions[0]?.text).toBe('<img src=x onerror=alert(1)>');
  });
  it('refuses a body over 10 kB', async () => {
    expect((await post('/api/reactions', { ...reaction, text: 'x'.repeat(20_000) })).status).toBe(413);
  });
});

describe('errors', () => {
  it('unknown API paths are 404 JSON, not HTML', async () => {
    const response = await fetch(`${base}/api/nope`);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Not found.' });
  });
  it('an unexpected failure is a 500 that says nothing about the cause', async () => {
    const broken = createApp({ store: { ...store, state: () => { throw new Error('secret detail at /srv/app.ts'); } } });
    const s = broken.listen(0, '127.0.0.1');
    await new Promise((r) => s.once('listening', r));
    const response = await fetch(`http://127.0.0.1:${(s.address() as AddressInfo).port}/api/state`);
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toMatch(/secret|srv/);
    await new Promise((r) => s.close(r));
  });
});

describe('GET /api/stream (server-sent events)', () => {
  async function readEvents(count: number, act: () => Promise<unknown>) {
    const controller = new AbortController();
    const response = await fetch(`${base}/api/stream`, { signal: controller.signal });
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    const events: string[] = [];
    let buffer = '';
    let acted = false;
    while (events.length < count) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (let i = buffer.indexOf('\n\n'); i !== -1; i = buffer.indexOf('\n\n')) {
        const chunk = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        if (chunk.startsWith('data: ')) events.push(chunk.slice(6));
      }
      if (!acted && events.length === 1) {
        acted = true;
        await act();
      }
    }
    controller.abort();
    return events.map((e) => StateSchema.parse(JSON.parse(e)));
  }

  it('sends the state at once, and again after each change', async () => {
    const [first, second] = await readEvents(2, () => post('/api/matches', MATCH, TOKEN));
    expect(first!.matches).toHaveLength(4);
    expect(second!.matches).toHaveLength(5);
  });
  it('forgets a client that went away', async () => {
    await readEvents(1, async () => undefined);
    await new Promise((r) => setTimeout(r, 100));
    // a change after the client left must not throw (a dead listener would write to a closed socket)
    expect((await post('/api/matches', MATCH, TOKEN)).status).toBe(201);
  });
});

describe('serving the built web app', () => {
  it('serves index.html and compresses it; the event stream is never compressed', async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'hw6-dist-'));
    writeFileSync(join(dir, 'index.html'), `<!doctype html><title>x</title>${'<p>padding</p>'.repeat(200)}`);
    const web = createApp({ store: createStore(), webDist: dir }).listen(0, '127.0.0.1');
    await new Promise((r) => web.once('listening', r));
    const root = `http://127.0.0.1:${(web.address() as AddressInfo).port}`;
    const page = await fetch(`${root}/`, { headers: { 'Accept-Encoding': 'gzip' } });
    expect(page.headers.get('content-encoding')).toBe('gzip');
    expect(await page.text()).toContain('<title>x</title>');
    const controller = new AbortController();
    const stream = await fetch(`${root}/api/stream`, { headers: { 'Accept-Encoding': 'gzip' }, signal: controller.signal });
    expect(stream.headers.get('content-encoding')).toBeNull();
    controller.abort();
    await new Promise((r) => web.close(r));
  });
});

describe('readConfig', () => {
  it('defaults the port and treats an empty token as none', () => {
    expect(readConfig({ ADMIN_TOKEN: '' })).toMatchObject({ PORT: 3008 });
    expect(readConfig({ ADMIN_TOKEN: '' }).ADMIN_TOKEN).toBeUndefined();
  });
  it('refuses a short token and a bad port, without echoing the token', () => {
    expect(() => readConfig({ ADMIN_TOKEN: 'short-secret' })).toThrow(/at least 16/);
    try {
      readConfig({ ADMIN_TOKEN: 'short-secret' });
    } catch (error) {
      expect(String(error)).not.toContain('short-secret');
    }
    expect(() => readConfig({ PORT: '70000' })).toThrow();
  });
});
