// apps/web/tests/feed.test.tsx — the feed: loading, live delta events, post cards and the stories strip.
import { StrictMode } from 'react';
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.tsx';
import { renderWithRouter } from './router.tsx';
import { storiesFrom } from '../src/feed/StoriesStrip.tsx';
import { fakeApi, fakeRealtime, json, post } from './fakes.ts';

let api: ReturnType<typeof fakeApi>;
let live: ReturnType<typeof fakeRealtime>;

function setup(initial = [post(2), post(1)], { strict = false } = {}) {
  api = fakeApi(initial);
  live = fakeRealtime();
  vi.stubGlobal('fetch', api.fetchMock);
  const tree = <App auth={null} realtime={live.source} />;
  return renderWithRouter(strict ? <StrictMode>{tree}</StrictMode> : tree);
}

const cards = () => screen.queryAllByRole('article');
const names = () => cards().map((card) => within(card).getByRole('heading', { level: 3 }).textContent);
const flush = () => act(async () => {});

describe('loading the feed', () => {
  it('shows a busy status, then the posts newest first', async () => {
    setup([post(1), post(3), post(2)]);
    expect(screen.getByRole('status', { busy: true })).toHaveTextContent('Loading');
    await flush();
    expect(names()).toEqual(['User 3', 'User 2', 'User 1']);
  });

  it('says so when there is no evidence yet', async () => {
    setup([]);
    await flush();
    expect(screen.getByText('No evidence has been submitted yet.')).toBeInTheDocument();
  });

  it('shows an alert with the server message and loads again on request', async () => {
    const user = userEvent.setup();
    api = fakeApi([post(1)]);
    api.state.override = (call) => (call.method === 'GET' && api.gets().length === 1 ? json({ error: 'Database is down.' }, 500) : null);
    vi.stubGlobal('fetch', api.fetchMock);
    renderWithRouter(<App auth={null} realtime={null} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Database is down.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('article')).toBeInTheDocument();
  });

  it('refuses data of the wrong shape instead of rendering it', async () => {
    api = fakeApi();
    api.state.override = () => json([{ _id: 'not-an-id', caption: 'x' }]);
    vi.stubGlobal('fetch', api.fetchMock);
    renderWithRouter(<App auth={null} realtime={null} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('data this app does not understand');
  });

  it('refuses a post whose media URL is a script', async () => {
    setup([post(1, { mediaUrl: 'javascript:alert(1)' })]);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(cards()).toHaveLength(0);
  });

  it('aborts the request when the page goes away', () => {
    const view = setup();
    const signal = (api.fetchMock.mock.calls[0]?.[1] as RequestInit).signal as AbortSignal;
    expect(signal.aborted).toBe(false);
    view.unmount();
    expect(signal.aborted).toBe(true);
  });
});

describe('live updates (delta, no refetch)', () => {
  it('prepends an inserted post without fetching the feed again', async () => {
    setup();
    await flush();
    act(() => live.emit(post(9)));
    expect(names()).toEqual(['User 9', 'User 2', 'User 1']);
    expect(api.gets()).toHaveLength(1);
  });

  it('ignores an event for a post that is already shown (one card per _id)', async () => {
    setup();
    await flush();
    act(() => live.emit(post(2)));
    act(() => live.emit(post(2)));
    expect(cards()).toHaveLength(2);
  });

  it('drops a payload that is not a post', async () => {
    setup();
    await flush();
    for (const bad of [null, 'text', {}, { _id: 'x' }, { ...post(7), mediaUrl: 'javascript:1' }, { ...post(8), createdAt: 'today' }]) {
      act(() => live.emit(bad));
    }
    expect(cards()).toHaveLength(2);
  });

  it('keeps an event that arrives while the first page is still loading', async () => {
    setup();
    act(() => live.emit(post(9))); // before the fetch has answered
    await flush();
    expect(names()).toEqual(['User 9', 'User 2', 'User 1']);
  });

  it('subscribes once, however often the page renders, and unsubscribes on unmount', async () => {
    const view = setup();
    await flush();
    act(() => live.emit(post(5)));
    act(() => live.emit(post(6)));
    expect(live.source.subscribe).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(live.handlers.size).toBe(0);
  });

  it('under Strict Mode leaves exactly one subscription', async () => {
    const view = setup([post(1)], { strict: true });
    await flush();
    expect(live.handlers.size).toBe(1);
    view.unmount();
    expect(live.handlers.size).toBe(0);
  });
});

describe('post card', () => {
  beforeEach(async () => {
    setup([post(1, { username: 'Himass' })]);
    await flush();
  });

  it('has Like, Verify and Share as buttons whose name starts with the visible text and says whose evidence it is', () => {
    for (const action of ['Like', 'Verify', 'Share']) {
      const button = screen.getByRole('button', { name: `${action} evidence by Himass` });
      expect(button).toHaveTextContent(action);
    }
  });

  it('toggles aria-pressed on Like and Verify and keeps the label', async () => {
    const user = userEvent.setup();
    const like = screen.getByRole('button', { name: 'Like evidence by Himass' });
    expect(like).toHaveAttribute('aria-pressed', 'false');
    await user.click(like);
    expect(like).toHaveAttribute('aria-pressed', 'true');
    expect(like).toHaveTextContent('Like');
    await user.click(like);
    expect(like).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText('Marked as verified by you')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Verify evidence by Himass' }));
    expect(screen.getByText('Marked as verified by you')).toBeInTheDocument();
  });

  it('shares by copying the link, and says so', async () => {
    const user = userEvent.setup(); // user-event provides a clipboard
    await user.click(screen.getByRole('button', { name: 'Share evidence by Himass' }));
    expect(await navigator.clipboard.readText()).toBe('https://cdn.test/evidence/uid-1/1.png');
    expect(screen.getByText('Link copied.')).toBeInTheDocument();
  });

  it('gives the image the caption as alt, a reserved size and one fallback', () => {
    const image = screen.getByRole('img', { name: 'Evidence 1' });
    expect(image).toHaveAttribute('width', '800');
    expect(image).toHaveAttribute('height', '600');
    fireEvent.error(image);
    const fallback = image.getAttribute('src');
    expect(fallback).toMatch(/^data:image\/svg/);
    image.setAttribute('src', 'x.png');
    fireEvent.error(image);
    expect(image.getAttribute('src')).toBe('x.png'); // no loop
  });

  it('shows the time in a <time> with the machine value', () => {
    expect(screen.getByText('11 Dec 2026, 10:01 UTC')).toHaveAttribute('datetime', post(1).createdAt);
  });
});

describe('the stories strip', () => {
  it('shows one story per contributor, their newest post', () => {
    const list = [post(5, { authorUid: 'a', username: 'A' }), post(4, { authorUid: 'b', username: 'B' }), post(3, { authorUid: 'a', username: 'A' })];
    expect(storiesFrom(list).map((s) => [s.username, s.postId])).toEqual([
      ['A', post(5)._id],
      ['B', post(4)._id],
    ]);
  });

  it('follows live posts, and each story links to its card', async () => {
    setup([post(1, { authorUid: 'a', username: 'A' })]);
    await flush();
    act(() => live.emit(post(2, { authorUid: 'b', username: 'B' })));
    const strip = screen.getByRole('region', { name: 'Latest from contributors' });
    expect(within(strip).getAllByRole('link').map((a) => a.textContent)).toEqual(['B', 'A']);
    expect(within(strip).getByRole('link', { name: 'B' })).toHaveAttribute('href', `#post-${post(2)._id}`);
    expect(document.getElementById(`post-${post(2)._id}`)).not.toBeNull();
  });
});
