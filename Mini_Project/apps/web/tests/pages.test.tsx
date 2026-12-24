// apps/web/tests/pages.test.tsx — the dossier, tracker and reel pages, and the navigation frame.
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.tsx';
import { ALICE, fakeAuth, fakeRealtime, json } from './fakes.ts';
import { dossier, fakeHubApi, match, oid, reaction, reel, trackerState } from './data.ts';
import { renderWithRouter } from './router.tsx';

let api: ReturnType<typeof fakeHubApi>;
let live: ReturnType<typeof fakeRealtime>;
const flush = () => act(async () => {});

function open(path: string, { signedIn = false, data = {} as Parameters<typeof fakeHubApi>[0] } = {}) {
  api = fakeHubApi(data);
  live = fakeRealtime();
  vi.stubGlobal('fetch', api.fetchMock);
  return renderWithRouter(<App auth={fakeAuth(signedIn ? ALICE : null).client} realtime={live.source} modelContext={null} />, path);
}

describe('the frame', () => {
  it('has a skip link, a main landmark and one h1 per page', async () => {
    open('/dossiers', { data: { dossiers: [dossier(1)] } });
    await flush();
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#content');
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('opens the menu in a modal drawer, which closes with its button and when a link is followed', async () => {
    const user = userEvent.setup();
    open('/');
    await flush();
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const drawer = screen.getByRole('dialog', { name: 'Menu' });
    expect(within(drawer).getAllByRole('link')).toHaveLength(4);
    await user.click(within(drawer).getByRole('link', { name: 'Dossiers' }));
    await flush();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Verified dossiers' })).toBeInTheDocument();
  });

  it('says so for a path that does not exist', async () => {
    open('/nowhere');
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('This page does not exist.');
  });
});

describe('dossiers', () => {
  it('lists the dossiers with their totals and links each to /dossier/:id', async () => {
    open('/dossiers', { data: { dossiers: [dossier(2), dossier(1, { signatures: 1 })] } });
    await flush();
    expect(screen.getByRole('link', { name: 'Dossier 2' })).toHaveAttribute('href', `/dossier/${oid(2)}`);
    expect(screen.getByText('signature')).toBeInTheDocument(); // singular for exactly one
  });

  it('shows one dossier with its sources, which open safely in a new tab', async () => {
    open(`/dossier/${oid(3)}`, { data: { dossiers: [dossier(3)] } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Dossier 3' })).toBeInTheDocument();
    const source = screen.getByRole('link', { name: /Source/ });
    expect(source).toHaveAttribute('href', 'https://source.test/3');
    expect(source).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('says so when the dossier does not exist', async () => {
    open(`/dossier/${oid(9)}`, { data: { dossiers: [dossier(1)] } });
    expect(await screen.findByRole('heading', { name: 'Dossier not found' })).toBeInTheDocument();
  });

  it('asks a visitor to sign in instead of calling the API', async () => {
    const user = userEvent.setup();
    open(`/dossier/${oid(1)}`, { data: { dossiers: [dossier(1)] } });
    await screen.findByRole('heading', { level: 1, name: 'Dossier 1' });
    await user.click(screen.getByRole('button', { name: 'Sign the petition' }));
    expect(screen.getByText('Sign in to sign the petition.')).toBeInTheDocument();
    expect(api.posts()).toHaveLength(0);
  });

  it('signs with the Bearer token and shows the new total; signing again says so and does not count twice', async () => {
    const user = userEvent.setup();
    open(`/dossier/${oid(1)}`, { signedIn: true, data: { dossiers: [dossier(1, { signatures: 10 })] } });
    await screen.findByRole('heading', { level: 1, name: 'Dossier 1' });
    await user.click(screen.getByRole('button', { name: 'Sign the petition' }));
    expect(await screen.findByText('Thank you. Your signature was counted.')).toBeInTheDocument();
    expect(screen.getByText('11')).toBeInTheDocument();
    expect(api.posts()[0]?.headers['Authorization']).toBe('Bearer token-alice');
    await user.click(screen.getByRole('button', { name: 'Sign the petition' }));
    expect(await screen.findByText('You had already signed this petition.')).toBeInTheDocument();
    expect(screen.getByText('11')).toBeInTheDocument();
  });

  it('follows the live total from another visitor without fetching again', async () => {
    open(`/dossier/${oid(1)}`, { data: { dossiers: [dossier(1, { signatures: 10 })] } });
    await screen.findByRole('heading', { level: 1, name: 'Dossier 1' });
    const fetches = api.fetchMock.mock.calls.length;
    act(() => live.emit({ _id: oid(1), signatures: 25 }, 'petition.updated'));
    expect(screen.getByText('25')).toBeInTheDocument();
    expect(api.fetchMock.mock.calls.length).toBe(fetches);
  });
});

describe('Man Dan FC tracker', () => {
  const lost = [match(1, 1, 0), match(2, 0, 1), match(3, 0, 2)];

  it('shows the streak, the gap to the team second from the bottom and the table', async () => {
    open('/tracker', { data: { tracker: trackerState(lost) } });
    expect(await screen.findByText('2 defeats in a row')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText(/second from the bottom/)).toBeInTheDocument();
  });

  it('a live match changes the streak and the table with no request', async () => {
    open('/tracker', { data: { tracker: trackerState(lost) } });
    await screen.findByText('2 defeats in a row');
    const fetches = api.fetchMock.mock.calls.length;
    act(() => live.emit(match(4, 0, 3), 'match.inserted'));
    expect(screen.getByText('3 defeats in a row')).toBeInTheDocument();
    expect(api.fetchMock.mock.calls.length).toBe(fetches);
  });

  it('drops an event of the right name with a payload of the wrong shape', async () => {
    open('/tracker', { data: { tracker: trackerState(lost) } });
    await screen.findByText('2 defeats in a row');
    act(() => live.emit({ id: 'x', opponent: 'A' }, 'match.inserted'));
    act(() => live.emit(match(5, 0, 1), 'constructor'));
    expect(screen.getByText('2 defeats in a row')).toBeInTheDocument();
  });

  it('shows the reactions to the latest match, newest first', async () => {
    open('/tracker', { data: { tracker: trackerState(lost, [reaction(1, oid(3)), reaction(2, oid(3)), reaction(3, oid(1))]) } });
    await screen.findByText('Reaction 2');
    const texts = screen.getAllByText(/^Reaction \d$/).map((n) => n.textContent);
    expect(texts).toEqual(['Reaction 2', 'Reaction 1']);
  });

  it('asks a visitor to sign in before reacting', async () => {
    open('/tracker', { data: { tracker: trackerState(lost) } });
    expect(await screen.findByRole('button', { name: 'Sign in to react' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Post reaction' })).toBeNull();
  });

  it('posts a reaction with a client request id and the Bearer token, and shows it', async () => {
    const user = userEvent.setup();
    open('/tracker', { signedIn: true, data: { tracker: trackerState(lost) } });
    await user.type(await screen.findByLabelText('Your name'), 'Linh');
    await user.type(screen.getByLabelText(/Your reaction/), 'Again.');
    await user.click(screen.getByRole('button', { name: 'Post reaction' }));
    expect(await screen.findByText('Again.')).toBeInTheDocument();
    const call = api.posts()[0];
    expect(call?.headers['Authorization']).toBe('Bearer token-alice');
    expect(call?.body).toMatchObject({ matchId: oid(3), author: 'Linh', clientRequestId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });

  it('keeps the same request id when a send fails and is repeated', async () => {
    const user = userEvent.setup();
    open('/tracker', { signedIn: true, data: { tracker: trackerState(lost) } });
    await user.type(await screen.findByLabelText('Your name'), 'Linh');
    await user.type(screen.getByLabelText(/Your reaction/), 'Again.');
    api.state.override = (url, method) => (method === 'POST' && url === '/api/v2/tracker/reactions' ? json({ error: 'Database is down.' }, 500) : null);
    await user.click(screen.getByRole('button', { name: 'Post reaction' }));
    await screen.findByText('Database is down.');
    api.state.override = null;
    await user.click(screen.getByRole('button', { name: 'Post reaction' }));
    await screen.findByText('Again.');
    const ids = api.posts().map((c) => (c.body as { clientRequestId: string }).clientRequestId);
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
  });

  it('shows the server message when the tracker cannot load, and loads again on request', async () => {
    const user = userEvent.setup();
    api = fakeHubApi({ tracker: trackerState(lost) });
    api.state.override = (url) => (url === '/api/v2/tracker' && api.state.calls.filter((c) => c.url === url).length === 1 ? json({ error: 'Database is down.' }, 500) : null);
    live = fakeRealtime();
    vi.stubGlobal('fetch', api.fetchMock);
    renderWithRouter(<App auth={null} realtime={live.source} modelContext={null} />, '/tracker');
    expect(await screen.findByRole('alert')).toHaveTextContent('Database is down.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('2 defeats in a row')).toBeInTheDocument();
  });
});

describe('reels', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });

  it('lists reels newest first, each video named by its caption, muted and looping for inline play', async () => {
    open('/reels', { data: { reels: [reel(1), reel(2)] } });
    const videos = await screen.findAllByLabelText(/^Reel \d$/);
    expect(videos.map((v) => v.getAttribute('aria-label'))).toEqual(['Reel 2', 'Reel 1']);
    expect(videos[0]).toHaveProperty('muted', true);
    expect(videos[0]).toHaveAttribute('loop');
    expect(videos[0]).toHaveAttribute('playsinline');
  });

  it('shows a reel that arrives live', async () => {
    open('/reels', { data: { reels: [reel(1)] } });
    await screen.findByLabelText('Reel 1');
    act(() => live.emit(reel(5), 'reel.inserted'));
    expect(screen.getByLabelText('Reel 5')).toBeInTheDocument();
  });

  it('the play button is a toggle: its text and name stay, aria-pressed follows the video', async () => {
    const user = userEvent.setup();
    open('/reels', { data: { reels: [reel(1)] } });
    const button = await screen.findByRole('button', { name: 'Play reel by Player 1' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    const video = screen.getByLabelText('Reel 1') as HTMLVideoElement;
    Object.defineProperty(video, 'paused', { value: true, configurable: true });
    await user.click(button);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
    act(() => video.dispatchEvent(new Event('play')));
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveTextContent('Play');
    act(() => video.dispatchEvent(new Event('pause')));
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows the telemetry HUD readout for a reel that has telemetry, and says so when it has none', async () => {
    open('/reels', { data: { reels: [reel(2, { telemetry: [{ t: 0, x: 0, y: 0 }, { t: 1, x: 0.6, y: 0.8 }] }), reel(1)] } });
    expect(await screen.findByText(/peak 1\.00/)).toBeInTheDocument();
    expect(screen.getByText('No recoil telemetry was recorded for this reel.')).toBeInTheDocument();
  });

  it('asks a visitor to sign in before publishing a reel', async () => {
    open('/reels');
    expect(await screen.findByRole('button', { name: 'Sign in to publish' })).toBeInTheDocument();
  });
});
