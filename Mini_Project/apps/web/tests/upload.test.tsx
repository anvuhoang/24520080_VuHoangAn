// apps/web/tests/upload.test.tsx — the signed upload to Cloudinary with its optimistic card: sign, POST the file, create the
// post by public id. And the avatar FormData.
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App.tsx';
import { renderWithRouter } from './router.tsx';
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
  renderWithRouter(<App auth={auth.client} realtime={live.source} />);
  await screen.findAllByRole('article');
  return auth;
}

const fileInput = () => screen.getByLabelText('Image (JPEG, PNG or WebP, at most 5 MB)');
const caption = () => screen.getByLabelText('Description');
const publish = () => screen.getByRole('button', { name: 'Publish evidence' });
const pendingCard = (text: string) => screen.getByRole('article', { name: new RegExp(text) });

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

describe('signed upload with an optimistic card', () => {
  it('signs, POSTs the file with exactly the signed fields to Cloudinary, then creates the post by public id', async () => {
    const events = userEvent.setup();
    await setup();
    const file = pngFile('proof.png', 321);
    await fill(events, file);
    await events.click(publish());
    await screen.findByText('Evidence published.');

    expect(api.posts().map((c) => c.url)).toEqual(['/api/v2/media/sign', '/api/v2/posts']);
    expect(api.posts()[0]?.body).toEqual({ kind: 'image', mimeType: 'image/png', size: 321 });
    expect(api.posts()[0]?.headers['Authorization']).toBe('Bearer token-alice');
    const xhr = FakeXhr.instances[0]!;
    expect([xhr.method, xhr.url]).toEqual(['POST', 'https://api.cloudinary.test/v1_1/demo/image/upload']);
    expect(xhr.headers).toEqual({}); // no token for the storage, and no Content-Type: the browser writes the boundary
    const form = xhr.body as FormData;
    expect([...form.keys()]).toEqual(['api_key', 'timestamp', 'signature', 'public_id', 'allowed_formats', 'file']); // the file last
    expect(form.get('public_id')).toBe('evidence/alice/100');
    expect(form.get('allowed_formats')).toBe('jpg,png,webp');
    expect(form.get('file')).toBeInstanceOf(File);
    expect(api.posts()[1]?.body).toEqual({ caption: 'The replay at round 14', publicId: 'evidence/alice/100', clientRequestId: expect.stringMatching(/^[0-9a-f-]{36}$/) }); // no link written by the client
  });

  it('shows the card at once, with a preview, and clears the form before anything is confirmed', async () => {
    const events = userEvent.setup();
    await setup();
    FakeXhr.auto = null;
    await fill(events);
    await events.click(publish());
    const card = pendingCard('Publishing: The replay at round 14');
    expect(card).toHaveAttribute('aria-busy', 'true');
    expect(card.querySelector('img')).toHaveAttribute('src', expect.stringMatching(/^blob:/));
    expect(caption()).toHaveValue('');
    expect(screen.getAllByRole('article')).toHaveLength(2);
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
    await act(async () => FakeXhr.instances[0]!.respond(200));
    await screen.findByText('Evidence published.');
    expect(screen.getAllByRole('article')).toHaveLength(2); // the card was replaced by the real post, not kept beside it
    expect(screen.queryByRole('article', { name: /Publishing/ })).toBeNull();
    expect(screen.getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('Alice');
  });

  it('shows one card when the live event arrives before the answer of the API', async () => {
    const events = userEvent.setup();
    await setup();
    let release: () => void = () => {};
    api.state.override = (c) => (c.url === '/api/v2/posts' && c.method === 'POST' ? new Promise((resolve) => (release = () => resolve(json(post(100, { authorUid: 'alice', username: 'Alice', caption: 'The replay at round 14', mediaUrl: 'https://res.cloudinary.test/demo/image/upload/evidence/alice/100.png', createdAt: '2026-12-11T12:00:00.000Z' }), 201)))) : null);
    await fill(events);
    await events.click(publish());
    await vi.waitFor(() => expect(api.posts()).toHaveLength(2)); // the post request is out and waiting
    act(() => live.emit(post(100, { authorUid: 'alice', username: 'Alice', caption: 'The replay at round 14', mediaUrl: 'https://res.cloudinary.test/demo/image/upload/evidence/alice/100.png', createdAt: '2026-12-11T12:00:00.000Z' })));
    expect(screen.getAllByRole('article')).toHaveLength(2); // the old post and the new one: the pending card is hidden
    expect(screen.queryByRole('article', { name: /Publishing/ })).toBeNull();
    await act(async () => release());
    await screen.findByText('Evidence published.');
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('shows the upload progress from the storage request on the card', async () => {
    const events = userEvent.setup();
    await setup();
    FakeXhr.auto = null;
    await fill(events);
    await events.click(publish());
    const bar = await screen.findByRole('progressbar', { name: /Upload progress/ });
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
    act(() => FakeXhr.instances[0]!.progress(0.4));
    expect(bar).toHaveAttribute('value', '40');
    await act(async () => FakeXhr.instances[0]!.respond(200));
    expect(await screen.findByText('Evidence published.')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('can be cancelled: the request is aborted, the card goes away and no post is created', async () => {
    const events = userEvent.setup();
    await setup();
    FakeXhr.auto = null;
    await fill(events);
    await events.click(publish());
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
    await events.click(screen.getByRole('button', { name: 'Cancel upload' }));
    expect(FakeXhr.instances[0]!.aborted).toBe(true);
    expect(await screen.findByText('Upload cancelled.')).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: /Publishing/ })).toBeNull();
    expect(api.posts().map((c) => c.url)).toEqual(['/api/v2/media/sign']);
  });

  it.each([
    ['the sign request is refused (401)', () => (api.state.override = (c) => (c.url === '/api/v2/media/sign' ? json({ error: 'The ID token is not valid.' }, 401) : null)), 0, 'The ID token is not valid.'],
    ['the storage refuses the file (403)', () => (FakeXhr.auto = 403), 1, 'The storage refused the file (403).'],
    ['the API cannot save the post (500)', () => (api.state.override = (c) => (c.url === '/api/v2/posts' && c.method === 'POST' ? json({ error: 'Something went wrong on the server.' }, 500) : null)), 1, 'Something went wrong on the server.'],
  ])('when %s, the card stays, says why and offers Retry and Dismiss', async (_label, breakIt, uploads, message) => {
    const events = userEvent.setup();
    await setup();
    breakIt();
    await fill(events);
    await events.click(publish());
    const card = await screen.findByRole('article', { name: /Not published: The replay at round 14/ });
    expect(within(card).getByRole('alert')).toHaveTextContent(message);
    expect(FakeXhr.instances).toHaveLength(uploads);
    expect(within(card).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    await events.click(within(card).getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('article', { name: /Not published/ })).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('Retry publishes the same file and caption once the problem is gone, and the failed card is replaced', async () => {
    const events = userEvent.setup();
    await setup();
    api.state.override = (c) => (c.url === '/api/v2/posts' && c.method === 'POST' ? json({ error: 'Something went wrong on the server.' }, 500) : null);
    await fill(events);
    await events.click(publish());
    const card = await screen.findByRole('article', { name: /Not published/ });
    api.state.override = null;
    await events.click(within(card).getByRole('button', { name: 'Retry' }));
    await screen.findByText('Evidence published.');
    expect(screen.queryByRole('article', { name: /Not published/ })).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(api.posts().filter((c) => c.url === '/api/v2/posts').at(-1)?.body).toEqual({ caption: 'The replay at round 14', publicId: expect.stringMatching(/^evidence\/alice\//), clientRequestId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    // the retry carries the SAME request id as the failed try, so the API can never make two posts from one publish
    const creates = api.posts().filter((c) => c.url === '/api/v2/posts').map((c) => (c.body as { clientRequestId: string }).clientRequestId);
    expect(creates).toHaveLength(2);
    expect(creates[1]).toBe(creates[0]);
  });

  it('refuses a storage answer that does not say what it should, and a file kept under another name', async () => {
    const events = userEvent.setup();
    await setup();
    FakeXhr.auto = null;
    await fill(events);
    await events.click(publish());
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
    await act(async () => FakeXhr.instances[0]!.respond(200, '<html>not json</html>'));
    expect(await screen.findByText('The storage answered with data this app does not understand.')).toBeInTheDocument();
    expect(api.posts().map((c) => c.url)).toEqual(['/api/v2/media/sign']);
  });

  it('does not create a post for a file the storage kept under another name', async () => {
    const events = userEvent.setup();
    await setup();
    FakeXhr.auto = null;
    await fill(events);
    await events.click(publish());
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
    await act(async () => FakeXhr.instances[0]!.respond(200, JSON.stringify({ public_id: 'evidence/bob/x', secure_url: 'https://res.cloudinary.test/x.png', bytes: 1, format: 'png' })));
    expect(await screen.findByText('The storage kept the file under another name.')).toBeInTheDocument();
    expect(api.posts().map((c) => c.url)).toEqual(['/api/v2/media/sign']);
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

  it('starts one upload for a double click: the form is empty after the first', async () => {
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

  it('can run two uploads at the same time, each with its own card', async () => {
    const events = userEvent.setup();
    await setup();
    FakeXhr.auto = null;
    await fill(events, pngFile('one.png'), 'First');
    await events.click(publish());
    await fill(events, pngFile('two.png'), 'Second');
    await events.click(publish());
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(2));
    expect(screen.getAllByRole('article', { name: /Publishing/ })).toHaveLength(2);
    await act(async () => FakeXhr.instances[1]!.respond(200));
    await vi.waitFor(() => expect(screen.getAllByRole('article', { name: /Publishing/ })).toHaveLength(1));
    expect(screen.getByRole('article', { name: 'Publishing: First' })).toBeInTheDocument();
  });

  it('aborts every upload that is still running when the page goes away, and frees the previews', async () => {
    const events = userEvent.setup();
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    api = fakeApi([post(1)]);
    vi.stubGlobal('fetch', api.fetchMock);
    FakeXhr.auto = null;
    const view = renderWithRouter(<App auth={fakeAuth(ALICE).client} realtime={fakeRealtime().source} />);
    await screen.findAllByRole('article');
    await fill(events);
    await events.click(publish());
    await vi.waitFor(() => expect(FakeXhr.instances).toHaveLength(1));
    view.unmount();
    expect(FakeXhr.instances[0]!.aborted).toBe(true);
    expect(revoke).toHaveBeenCalledWith(expect.stringMatching(/^blob:/));
  });

  it('frees the preview when the post is published', async () => {
    const events = userEvent.setup();
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    await setup();
    await fill(events);
    await events.click(publish());
    await screen.findByText('Evidence published.');
    expect(revoke).toHaveBeenCalledTimes(1);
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
