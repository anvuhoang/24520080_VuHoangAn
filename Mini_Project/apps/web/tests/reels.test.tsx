// apps/web/tests/reels.test.tsx — the reel upload, the telemetry file and the HUD loop.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.tsx';
import RecoilHud, { peakRecoil } from '../src/reels/RecoilHud.tsx';
import { readTelemetry } from '../src/reels/ReelUploadForm.tsx';
import { ALICE, FakeXhr, fakeAuth, fakeRealtime } from './fakes.ts';
import { fakeHubApi } from './data.ts';
import { renderWithRouter } from './router.tsx';

const file = (content: string, name = 'telemetry.json') => new File([content], name, { type: 'application/json' });
const video = (size = 1000, type = 'video/mp4', name = 'clip.mp4') => new File([new Uint8Array(size)], name, { type });

describe('readTelemetry', () => {
  it('returns null for no file and the points for a good one', async () => {
    expect(await readTelemetry(null)).toBeNull();
    expect(await readTelemetry(file('[{"t":0,"x":0,"y":0},{"t":1,"x":0.5,"y":-0.5}]'))).toEqual([{ t: 0, x: 0, y: 0 }, { t: 1, x: 0.5, y: -0.5 }]);
  });

  it.each([
    ['not json', 'The telemetry file is not valid JSON.'],
    ['{"a":1}', 'The telemetry must be a list'],
    ['[{"t":1,"x":0,"y":0},{"t":1,"x":0,"y":0}]', 'The telemetry must be a list'], // time must increase
    ['[{"t":0,"x":2,"y":0}]', 'The telemetry must be a list'], // out of range
  ])('refuses %s with a sentence a person can act on', async (content, message) => {
    expect(String(await readTelemetry(file(content)))).toContain(message);
  });

  it('refuses a file over 100 KB without reading it', async () => {
    expect(await readTelemetry(file('x'.repeat(100_001)))).toBe('The telemetry file is at most 100 KB.');
  });
});

describe('peakRecoil', () => {
  it('is the largest distance from the centre', () => {
    expect(peakRecoil([])).toBe(0);
    expect(peakRecoil([{ t: 0, x: 0.3, y: 0.4 }, { t: 1, x: -0.6, y: 0.8 }])).toBeCloseTo(1);
  });
});

describe('RecoilHud', () => {
  let frames: Map<number, FrameRequestCallback>;
  let next: number;
  beforeEach(() => {
    frames = new Map();
    next = 1;
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.set(next, cb);
      return next++;
    });
    vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id) => void frames.delete(id));
  });
  afterEach(() => vi.restoreAllMocks());

  const telemetry = [{ t: 0, x: 0, y: 0 }, { t: 1, x: 0.5, y: 0.5 }];
  const tick = (now: number) => {
    const [id, cb] = [...frames.entries()][0] ?? [];
    if (id === undefined || !cb) throw new Error('no frame is waiting');
    frames.delete(id);
    act(() => cb(now));
  };
  const videoRef = () => {
    const ref = createRef<HTMLVideoElement>();
    const element = document.createElement('video');
    Object.defineProperty(element, 'currentTime', { value: 1.2, configurable: true });
    (ref as { current: HTMLVideoElement | null }).current = element;
    return ref;
  };

  it('runs no loop while paused', () => {
    render(<RecoilHud video={videoRef()} telemetry={telemetry} playing={false} />);
    expect(frames.size).toBe(0);
    expect(screen.getByText(/paused/)).toBeInTheDocument();
  });

  it('moves the dot to the sample for the video time, measures its own rate, and stops on pause', () => {
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const { rerender, container } = render(<RecoilHud video={videoRef()} telemetry={telemetry} playing />);
    expect(frames.size).toBe(1);
    const dot = container.querySelectorAll('span')[1] as HTMLElement;
    tick(10);
    expect(dot.style.left).toBe('75%'); // x 0.5 -> 75 %
    expect(dot.style.top).toBe('25%'); // y 0.5 (up) -> 25 % from the top
    for (let i = 1; i <= 29; i += 1) tick(10 + i * 16.667);
    tick(10 + 30 * 16.667); // 500 ms later: the readout refreshes
    expect(screen.getByText(/HUD (5\d|6\d) fps/)).toBeInTheDocument();
    rerender(<RecoilHud video={videoRef()} telemetry={telemetry} playing={false} />);
    expect(frames.size).toBe(0); // the loop was cancelled
  });

  it('cancels the loop on unmount', () => {
    const view = render(<RecoilHud video={videoRef()} telemetry={telemetry} playing />);
    view.unmount();
    expect(frames.size).toBe(0);
  });
});

describe('publishing a reel', () => {
  let api: ReturnType<typeof fakeHubApi>;
  beforeEach(() => {
    FakeXhr.reset();
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    api = fakeHubApi();
    vi.stubGlobal('fetch', api.fetchMock);
  });

  async function setup() {
    renderWithRouter(<App auth={fakeAuth(ALICE).client} realtime={fakeRealtime().source} modelContext={null} />, '/reels');
    await screen.findByRole('button', { name: 'Publish reel' });
  }
  const fillVideo = (events: ReturnType<typeof userEvent.setup>, f = video()) => events.upload(screen.getByLabelText(/^Video/), f);
  const caption = (events: ReturnType<typeof userEvent.setup>) => events.type(screen.getByLabelText('Description'), 'Handcam of round 14');

  it('signs for a VIDEO, posts the file straight to the storage, then records the reel with the public id and a request id', async () => {
    const events = userEvent.setup();
    await setup();
    await fillVideo(events);
    await caption(events);
    await events.click(screen.getByRole('button', { name: 'Publish reel' }));
    expect(await screen.findByText('Reel published.')).toBeInTheDocument();
    const [sign, create] = api.posts();
    expect(sign?.body).toEqual({ kind: 'video', mimeType: 'video/mp4', size: 1000 });
    expect(FakeXhr.instances[0]?.url).toBe('https://api.cloudinary.test/v1_1/demo/video/upload');
    expect(create?.body).toEqual({ caption: 'Handcam of round 14', publicId: 'reels/alice/1', clientRequestId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(await screen.findByLabelText('Handcam of round 14')).toBeInTheDocument();
  });

  it('sends the telemetry that was in the file', async () => {
    const events = userEvent.setup();
    await setup();
    await fillVideo(events);
    await caption(events);
    await events.upload(screen.getByLabelText(/Recoil telemetry/), file('[{"t":0,"x":0,"y":0},{"t":1,"x":0.2,"y":0.1}]'));
    await events.click(screen.getByRole('button', { name: 'Publish reel' }));
    await screen.findByText('Reel published.');
    expect(api.posts()[1]?.body).toMatchObject({ telemetry: [{ t: 0, x: 0, y: 0 }, { t: 1, x: 0.2, y: 0.1 }] });
  });

  it('refuses a wrong telemetry file before anything is uploaded', async () => {
    const events = userEvent.setup();
    await setup();
    await fillVideo(events);
    await caption(events);
    await events.upload(screen.getByLabelText(/Recoil telemetry/), file('not json'));
    await events.click(screen.getByRole('button', { name: 'Publish reel' }));
    expect(await screen.findByText('The telemetry file is not valid JSON.')).toBeInTheDocument();
    expect(api.posts()).toHaveLength(0);
  });

  it('refuses a picture, an empty file and a clip over 50 MB with a reason, and sends nothing', async () => {
    const events = userEvent.setup({ applyAccept: false });
    await setup();
    await caption(events);
    for (const [f, text] of [[video(10, 'image/png', 'a.png'), 'Use an MP4, WebM or MOV video.'], [video(0), 'This file is empty.'], [video(50 * 1024 * 1024 + 1), 'The video must be 50 MB or smaller.']] as const) {
      await fillVideo(events, f);
      await events.click(screen.getByRole('button', { name: 'Publish reel' }));
      expect(await screen.findByText(text)).toBeInTheDocument();
    }
    expect(api.posts()).toHaveLength(0);
  });

  it('a failed upload offers Retry, and the retry keeps the request id', async () => {
    const events = userEvent.setup();
    await setup();
    await fillVideo(events);
    await caption(events);
    api.state.override = (url, method) => (url === '/api/v2/reels' && method === 'POST' ? new Response(JSON.stringify({ error: 'Database is down.' }), { status: 500, headers: { 'Content-Type': 'application/json' } }) : null);
    await events.click(screen.getByRole('button', { name: 'Publish reel' }));
    expect(await screen.findByText(/Not published: Database is down\./)).toBeInTheDocument();
    api.state.override = null;
    await events.click(screen.getByRole('button', { name: 'Retry upload' }));
    await screen.findByText('Reel published.');
    const ids = api.posts().filter((c) => c.url === '/api/v2/reels').map((c) => (c.body as { clientRequestId: string }).clientRequestId);
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
  });

  it('can be cancelled while the file is going up', async () => {
    const events = userEvent.setup();
    FakeXhr.auto = null;
    await setup();
    await fillVideo(events);
    await caption(events);
    await events.click(screen.getByRole('button', { name: 'Publish reel' }));
    const cancel = await screen.findByRole('button', { name: 'Cancel upload' });
    await events.click(cancel);
    expect(await screen.findByText('Upload cancelled.')).toBeInTheDocument();
    expect(FakeXhr.instances[0]?.aborted).toBe(true);
    expect(api.posts().filter((c) => c.url === '/api/v2/reels')).toHaveLength(0);
  });
});
