// Exercise/Ex_0/tests/upload.test.tsx — the signed upload: sign, PUT to storage, create the post. And the avatar FormData.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.tsx';
import { fileProblem } from '../src/upload/uploadEvidence.ts';
import { ALICE, FakeXhr, fakeApi, fakeAuth, fakeRealtime, json, pngFile, post } from './fakes.ts';

let api: ReturnType<typeof fakeApi>;
let live: ReturnType<typeof fakeRealtime>;

beforeEach(() => {
  FakeXhr.reset();
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
});

async function setup(user = ALICE as typeof ALICE | null) {
  api = fakeApi([post(1)]);
  live = fakeRealtime();
  vi.stubGlobal('fetch', api.fetchMock);
  const auth = fakeAuth(user);
  render(<App auth={auth.client} realtime={live.source} />);
  await screen.findAllByRole('article');
  return auth;
}

const fileInput = () => screen.getByLabelText('Image (JPEG, PNG or WebP, at most 5 MB)');
const caption = () => screen.getByLabelText('Description');
const publish = () => screen.getByRole('button', { name: /Publish evidence|Publishing/ });

async function fill(events: ReturnType<typeof userEvent.setup>, file = pngFile(), text = '  The replay at round 14  ') {
  await events.upload(fileInput(), file);
  await events.type(caption(), text);
}

describe('fileProblem', () => {
  it('accepts the three types up to 5 MB and explains every refusal', () => {
    expect(fileProblem({ type: 'image/jpeg', size: 1 })).toBeNull();
    expect(fileProblem({ type: 'image/webp', size: 5 * 1024 * 1024 })).toBeNull();
    expect(fileProblem(null)).toBe('Choose an image first.');
    expect(fileProblem({ type: 'image/gif', size: 1 })).toMatch(/JPEG, PNG or WebP/);
    expect(fileProblem({ type: 'image/png', size: 0 })).toBe('This file is empty.');
    expect(fileProblem({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toBe('The image must be 5 MB or smaller.');
  });
});

describe('signed upload', () => {
  it('signs, PUTs the file itself to the storage URL, then creates the post, with a Bearer token', async () => {
    const events = userEvent.setup();
    await setup();
    const file = pngFile('proof.png', 321);
    await fill(events, file);
    await events.click(publish());
    await screen.findByText('Evidence published.');

    expect(api.posts().map((c) => c.url)).toEqual(['/api/v2/media/sign', '/api/v2/posts']);
    expect(api.posts()[0]?.body).toEqual({ mimeType: 'image/png', size: 321 });
    expect(api.posts()[0]?.headers['Authorization']).toBe('Bearer token-alice');
    const xhr = FakeXhr.instances[0]!;
    expect([xhr.method, xhr.url]).toEqual(['PUT', 'https://storage.test/evidence/alice/100.png?sig=1']);
    expect(xhr.headers).toEqual({ 'Content-Type': 'image/png' }); // the signed header, and no token for the storage
    expect(xhr.body).toBeInstanceOf(File); // the raw file: no multipart, no base64
    expect(api.posts()[1]?.body).toEqual({ caption: 'The replay at round 14', mediaUrl: 'https://cdn.test/evidence/alice/100.png' });
  });

  it('clears the form and shows the new card at the top, once, even when its live event also arrives', async () => {
    const events = userEvent.setup();
    await setup();
    await fill(events);
    await events.click(publish());
    await screen.findByText('Evidence published.');
    expect(caption()).toHaveValue('');
    const created = post(100, { authorUid: 'alice', username: 'Alice', caption: 'The replay at round 14', mediaUrl: 'https://cdn.test/evidence/alice/100.png', createdAt: '2026-12-11T12:00:00.000Z' });
    act(() => live.emit(created));
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('Alice');
  });

  it('shows the upload progress from the storage request', async () => {
    const events = userEvent.setup();
    await setup();
    FakeXhr.auto = null;
    await fill(events);
    await events.click(publish());
    const bar = await screen.findByRole('progressbar', { name: 'Upload progress' });
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
    act(() => FakeXhr.instances[0]!.progress(0.4));
    expect(bar).toHaveAttribute('value', '40');
    expect(publish()).toHaveAttribute('aria-disabled', 'true');
    await act(async () => FakeXhr.instances[0]!.respond(200));
    expect(await screen.findByText('Evidence published.')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('can be cancelled: the storage request is aborted and no post is created', async () => {
    const events = userEvent.setup();
    await setup();
    FakeXhr.auto = null;
    await fill(events);
    await events.click(publish());
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
    await events.click(screen.getByRole('button', { name: 'Cancel upload' }));
    expect(FakeXhr.instances[0]!.aborted).toBe(true);
    expect(await screen.findByText('Upload cancelled.')).toBeInTheDocument();
    expect(api.posts().map((c) => c.url)).toEqual(['/api/v2/media/sign']);
    expect(caption()).toHaveValue('  The replay at round 14  '); // kept for another try
  });

  it.each([
    ['the sign request is refused (401)', () => (api.state.override = (c) => (c.url === '/api/v2/media/sign' ? json({ error: 'The ID token is not valid.' }, 401) : null)), 0, /The ID token is not valid/],
    ['the storage refuses the file (403)', () => (FakeXhr.auto = 403), 1, /storage refused the file \(403\)/],
    ['the API cannot save the post (500)', () => (api.state.override = (c) => (c.url === '/api/v2/posts' && c.method === 'POST' ? json({ error: 'Something went wrong on the server.' }, 500) : null)), 1, /Something went wrong/],
  ])('when %s, it says so, stops there, and lets the user try again', async (_label, breakIt, puts, message) => {
    const events = userEvent.setup();
    await setup();
    breakIt();
    await fill(events);
    await events.click(publish());
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(FakeXhr.instances).toHaveLength(puts);
    expect(publish()).toHaveAttribute('aria-disabled', 'false');
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('sends nothing for a wrong file or an empty description, and focuses the field', async () => {
    const events = userEvent.setup({ applyAccept: false });
    await setup();
    await events.click(publish());
    expect(fileInput()).toHaveFocus();
    expect(fileInput()).toHaveAttribute('aria-invalid', 'true');
    await events.upload(fileInput(), pngFile('x.gif', 10, 'image/gif'));
    expect(fileInput()).toHaveAccessibleDescription('Use a JPEG, PNG or WebP image.');
    await events.upload(fileInput(), pngFile());
    await events.click(publish());
    expect(caption()).toHaveFocus();
    expect(caption()).toHaveAccessibleDescription('Describe what the image shows.');
    expect(api.posts()).toHaveLength(0);
  });

  it('asks for the token again after the upload, which may have outlived the first one', async () => {
    const events = userEvent.setup();
    let issued = 0;
    await setup({ ...ALICE, getIdToken: async () => `token-${++issued}` });
    await fill(events);
    await events.click(publish());
    await screen.findByText('Evidence published.');
    expect(api.posts().map((c) => c.headers['Authorization'])).toEqual(['Bearer token-1', 'Bearer token-2']);
  });

  it('empties the file input after publishing, so the same file can be chosen again', async () => {
    const events = userEvent.setup();
    await setup();
    await fill(events);
    await events.click(publish());
    await screen.findByText('Evidence published.');
    expect((fileInput() as HTMLInputElement).files).toHaveLength(0);
  });

  it('aborts an upload that is still running when the page goes away', async () => {
    const events = userEvent.setup();
    api = fakeApi([post(1)]);
    vi.stubGlobal('fetch', api.fetchMock);
    FakeXhr.auto = null;
    const view = render(<App auth={fakeAuth(ALICE).client} realtime={fakeRealtime().source} />);
    await screen.findAllByRole('article');
    await fill(events);
    await events.click(publish());
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
    view.unmount();
    expect(FakeXhr.instances[0]!.aborted).toBe(true);
  });

  it('starts one upload for a double click', async () => {
    const events = userEvent.setup();
    await setup();
    await fill(events);
    const button = publish();
    await act(async () => {
      button.click();
      button.click();
    });
    await screen.findByText('Evidence published.');
    expect(api.posts().filter((c) => c.url === '/api/v2/media/sign')).toHaveLength(1);
  });

  it('offers sign-in instead of the form to a visitor', async () => {
    await setup(null);
    expect(screen.queryByLabelText('Description')).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in to submit' })).toBeInTheDocument();
  });
});

describe('avatar (native FormData)', () => {
  it('sends the file in a FormData and sets NO Content-Type header, so the browser writes the boundary', async () => {
    const events = userEvent.setup();
    await setup();
    await events.upload(screen.getByLabelText('Change avatar'), pngFile('me.png'));
    expect(await screen.findByText('Avatar updated.')).toBeInTheDocument();
    const call = api.posts()[0]!;
    expect(call.url).toBe('/api/v2/avatar');
    expect(call.body).toBeInstanceOf(FormData);
    expect((call.body as FormData).get('avatar')).toBeInstanceOf(File);
    expect(Object.keys(call.headers)).toEqual(['Authorization']);
  });

  it('empties the input afterwards, so choosing the same file again sends it again', async () => {
    const events = userEvent.setup();
    await setup();
    const input = screen.getByLabelText('Change avatar') as HTMLInputElement;
    await events.upload(input, pngFile('me.png'));
    await screen.findByText('Avatar updated.');
    expect(input.files).toHaveLength(0);
  });

  it('shows the server message when the avatar is refused', async () => {
    const events = userEvent.setup();
    await setup();
    api.state.override = (c) => (c.url === '/api/v2/avatar' ? json({ error: 'The file is not the image it claims to be.' }, 400) : null);
    await events.upload(screen.getByLabelText('Change avatar'), pngFile('me.png'));
    expect(await screen.findByText('The file is not the image it claims to be.')).toBeInTheDocument();
  });
});
