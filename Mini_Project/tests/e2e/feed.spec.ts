// tests/e2e/feed.spec.ts — the app in a real browser: sign in, upload straight to Cloudinary, live delivery, accessibility.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { CLOUDINARY, PORTS, PUSHER } from './env.ts';
import { makePng } from './png.ts';

const EMAIL = `himass-${Date.now()}@example.com`;
const PASSWORD = 'correct horse battery';
const CAPTION = 'Round 14: the replay shows the recoil pattern';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

const problems: string[] = [];
test.beforeEach(({ page }) => {
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(`${message.type()}: ${message.text()} ${message.location().url}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
});

const violations = async (page: Page) => (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`);

async function signIn(page: Page, mode: 'create' | 'sign-in') {
  await page.getByRole('banner').getByRole('button', { name: 'Sign in' }).click();
  if (mode === 'create') await page.getByRole('button', { name: 'No account yet? Create one' }).click();
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel('Password').press('Enter');
  await expect(page.getByRole('region', { name: 'Account' })).toContainText(EMAIL);
}

test.describe.configure({ mode: 'serial' });

test('a visitor sees the empty feed, with no accessibility violation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('No evidence has been submitted yet.')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('#JusticeForHimassTanVuu');
  expect(await violations(page)).toEqual([]);
});

test('the sign-in dialog traps focus, closes with Esc and gives focus back', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('banner').getByRole('button', { name: 'Sign in' });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Sign in' });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    // BODY is the stop where focus leaves to the browser's own UI; no control of the page behind is ever reached
    expect(await page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement?.closest('dialog')))).toBe(true);
  }
  await page.keyboard.press('Enter'); // submit nothing / whatever is focused must not reach the page behind
  expect(await violations(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('sign up, publish with an optimistic card, and the picture really loads from storage', async ({ page }) => {
  const uploads: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/image/upload')) uploads.push({ url: request.url(), headers: request.headers(), body: request.postData() ?? '' });
  });
  // slow the confirmation of the API, so the card that is shown BEFORE the confirmation can be seen
  await page.route('**/api/v2/posts', async (route) => {
    if (route.request().method() === 'POST') await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });
  await page.goto('/');
  await signIn(page, 'create');

  await page.getByLabel('Image (JPEG, PNG or WebP, at most 5 MB)').setInputFiles({ name: 'replay.png', mimeType: 'image/png', buffer: makePng(80, 60, [56, 189, 248]) });
  await page.getByLabel('Description').fill(CAPTION);
  await page.getByRole('button', { name: 'Publish evidence' }).click();

  // optimistic: the card is there, marked busy, with a preview and a way to cancel; the form is already empty
  const pending = page.getByRole('article', { name: `Publishing: ${CAPTION}` });
  await expect(pending).toBeVisible();
  await expect(pending).toHaveAttribute('aria-busy', 'true');
  await expect(pending.getByRole('button', { name: 'Cancel upload' })).toBeVisible();
  await expect(page.getByLabel('Description')).toHaveValue('');

  await expect(page.getByText('Evidence published.')).toBeVisible();
  await expect(pending).toHaveCount(0);
  const card = page.getByRole('article').filter({ hasText: CAPTION });
  await expect(card).toHaveCount(1); // one card: the pending one was replaced, not kept beside the real one
  await expect.poll(() => card.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(80);

  expect(uploads).toHaveLength(1);
  expect(uploads[0]!.url).toBe(`http://127.0.0.1:${PORTS.cloudinary}/v1_1/${CLOUDINARY.cloudName}/image/upload`);
  expect(uploads[0]!.headers['content-type']).toMatch(/^multipart\/form-data; boundary=/); // the browser's own FormData
  expect(uploads[0]!.headers['authorization']).toBeUndefined(); // the token is never sent to the storage
  expect(uploads[0]!.body).toContain('name="signature"');
  expect(uploads[0]!.body).not.toContain(CLOUDINARY.apiSecret);

  await card.getByRole('button', { name: /^Like evidence by/ }).click();
  await expect(card.getByRole('button', { name: /^Like evidence by/ })).toHaveAttribute('aria-pressed', 'true');
  expect(await violations(page)).toEqual([]);
});

test('a failed publish keeps its card with Retry and Dismiss, and Retry then publishes it', async ({ page }) => {
  let failNext = true;
  await page.route('**/api/v2/posts', async (route) => {
    if (route.request().method() === 'POST' && failNext) {
      failNext = false;
      return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Something went wrong on the server.' }) });
    }
    return route.continue();
  });
  await page.goto('/');
  await signIn(page, 'sign-in');
  await page.getByLabel('Image (JPEG, PNG or WebP, at most 5 MB)').setInputFiles({ name: 'retry.png', mimeType: 'image/png', buffer: makePng(30, 20, [250, 204, 21]) });
  await page.getByLabel('Description').fill('Evidence that needs a second try');
  await page.getByRole('button', { name: 'Publish evidence' }).click();

  const failed = page.getByRole('article', { name: 'Not published: Evidence that needs a second try' });
  await expect(failed.getByRole('alert')).toContainText('Something went wrong');
  expect(await violations(page)).toEqual([]);
  await failed.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('Evidence published.')).toBeVisible();
  await expect(failed).toHaveCount(0);
  await expect(page.getByRole('article').filter({ hasText: 'Evidence that needs a second try' })).toHaveCount(1);
});

test('a second visitor gets a new post live, without fetching the feed again', async ({ page, browser }) => {
  const watcher = await browser.newPage();
  let feedRequests = 0;
  watcher.on('request', (request) => {
    if (request.method() === 'GET' && request.url().endsWith('/api/v2/posts')) feedRequests += 1;
  });
  const subscribed = watcher.waitForEvent('websocket').then((socket) => socket.waitForEvent('framereceived', (frame) => String(frame.payload).includes('subscription_succeeded')));
  await watcher.goto('http://127.0.0.1:4173/');
  await subscribed;
  await expect(watcher.getByRole('article')).toHaveCount(2);
  const before = feedRequests;

  await page.goto('/');
  await signIn(page, 'sign-in');
  await page.getByLabel('Image (JPEG, PNG or WebP, at most 5 MB)').setInputFiles({ name: 'second.png', mimeType: 'image/png', buffer: makePng(40, 30, [74, 222, 128]) });
  await page.getByLabel('Description').fill('A second angle of the same round');
  await page.getByRole('button', { name: 'Publish evidence' }).click();
  await expect(page.getByText('Evidence published.')).toBeVisible();

  await expect(watcher.getByRole('article')).toHaveCount(3);
  await expect(watcher.getByRole('article').first()).toContainText('A second angle');
  await expect(page.getByRole('article')).toHaveCount(3); // the author does not get a duplicate from the live event
  expect(feedRequests).toBe(before);
  await watcher.close();
});

test('the API and Cloudinary refuse what the browser would never send', async ({ page, request }) => {
  const noToken = await request.post('/api/v2/media/sign', { data: { mimeType: 'image/png', size: 10 } });
  expect(noToken.status()).toBe(401);

  await page.goto('/');
  await signIn(page, 'sign-in');
  const result = await page.evaluate(async () => {
    // the token the app itself uses, taken from a signed request
    const token = await new Promise<string>((resolve) => {
      const open = indexedDB.open('firebaseLocalStorageDb');
      open.onsuccess = () => {
        const all = open.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
        all.onsuccess = () => resolve((all.result[0] as { value: { stsTokenManager: { accessToken: string } } }).value.stsTokenManager.accessToken);
      };
    });
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    interface Signed { uploadUrl: string; apiKey: string; timestamp: number; signature: string; publicId: string; allowedFormats: string }
    const sign = async (body: object) => {
      const res = await fetch('/api/v2/media/sign', { method: 'POST', headers, body: JSON.stringify(body) });
      return { status: res.status, body: (await res.json()) as Signed };
    };
    const post = async (body: object) => (await fetch('/api/v2/posts', { method: 'POST', headers, body: JSON.stringify(body) })).status;
    const send = async (signed: Signed, bytes: Uint8Array, change: Record<string, string> = {}) => {
      const form = new FormData();
      const fields: Record<string, string> = { api_key: signed.apiKey, timestamp: String(signed.timestamp), signature: signed.signature, public_id: signed.publicId, allowed_formats: signed.allowedFormats, ...change };
      for (const [name, value] of Object.entries(fields)) form.set(name, value);
      form.set('file', new Blob([bytes as BlobPart], { type: 'image/png' }));
      const res = await fetch(signed.uploadUrl, { method: 'POST', body: form });
      return { status: res.status, url: res.ok ? ((await res.json()) as { secure_url: string }).secure_url : '' };
    };
    const png = (extra: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Uint8Array(extra)]);

    const tooBigRequest = await sign({ mimeType: 'image/png', size: 5 * 1024 * 1024 + 1 });
    const gifRequest = await sign({ mimeType: 'image/gif', size: 10 });

    const first = await sign({ mimeType: 'image/png', size: 100 });
    const otherName = await send(first.body, png(100), { public_id: 'evidence/someone-else/x' });
    const notAnImage = await send(first.body, new TextEncoder().encode('<html><script>alert(1)</script>'));
    const asSigned = await send(first.body, png(100));

    // the signature cannot limit the size: Cloudinary takes a big file, and the API refuses to publish it and deletes it
    const second = await sign({ mimeType: 'image/png', size: 100 });
    const big = await send(second.body, png(6 * 1024 * 1024));
    const publishBig = await post({ caption: 'too big', publicId: second.body.publicId });
    const bigAfter = (await fetch(big.url)).status;

    const foreign = await post({ caption: 'not mine', publicId: 'evidence/someone-else/x' });
    const unfinished = await sign({ mimeType: 'image/png', size: 100 });
    const neverUploaded = await post({ caption: 'nothing there', publicId: unfinished.body.publicId });
    return {
      tooBigRequest: tooBigRequest.status,
      gifRequest: gifRequest.status,
      otherName: otherName.status,
      notAnImage: notAnImage.status,
      asSigned: asSigned.status,
      bigUpload: big.status,
      publishBig,
      bigAfter,
      foreign,
      neverUploaded,
    };
  });
  expect(result).toEqual({
    tooBigRequest: 400,
    gifRequest: 400,
    otherName: 401,
    notAnImage: 400,
    asSigned: 200,
    bigUpload: 200,
    publishBig: 400,
    bigAfter: 404,
    foreign: 400,
    neverUploaded: 400,
  });
});

test('no sideways scrolling and targets of at least 44 px at three widths', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('article')).toHaveCount(3);
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      smallest: Math.round(Math.min(...[...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)))),
    }));
    expect(layout.scrollWidth, `${width}px`).toBe(layout.innerWidth);
    expect(layout.smallest, `${width}px`).toBeGreaterThanOrEqual(44);
  }
});

test('the browser bundle holds no server secret', () => {
  const assets = fileURLToPath(new URL('../../apps/web/dist/assets/', import.meta.url));
  const bundle = readdirSync(assets).map((name) => readFileSync(join(assets, name), 'utf8')).join('\n');
  expect(bundle.length).toBeGreaterThan(1000);
  expect(bundle).toContain(PUSHER.key); // public on purpose
  expect(bundle).not.toContain(PUSHER.secret);
  expect(bundle).not.toContain(CLOUDINARY.apiSecret);
  expect(bundle).not.toContain('CLOUDINARY_API_SECRET');
});

test.afterAll(() => {
  // requests that the tests make fail on purpose (401, 400, 403) are written by the browser as console errors
  const unexpected = problems.filter((line) => !/status of (400|401|403|404|500)/.test(line));
  expect(unexpected).toEqual([]);
});
