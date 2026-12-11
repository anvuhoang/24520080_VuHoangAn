// Exercise/Ex_3/e2e/feed.spec.ts — the app in a real browser: sign in, upload straight to storage, live delivery, accessibility.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { PUSHER, STORAGE } from './env.ts';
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

test('sign up, upload straight to storage, and publish: the picture really loads from storage', async ({ page }) => {
  const storagePuts: Array<{ url: string; headers: Record<string, string> }> = [];
  page.on('request', (request) => {
    if (request.method() === 'PUT') storagePuts.push({ url: request.url(), headers: request.headers() });
  });
  await page.goto('/');
  await signIn(page, 'create');

  await page.getByLabel('Image (JPEG, PNG or WebP, at most 5 MB)').setInputFiles({ name: 'replay.png', mimeType: 'image/png', buffer: makePng(80, 60, [56, 189, 248]) });
  await page.getByLabel('Description').fill(CAPTION);
  await page.getByRole('button', { name: 'Publish evidence' }).click();
  await expect(page.getByText('Evidence published.')).toBeVisible();

  const card = page.getByRole('article').filter({ hasText: CAPTION });
  await expect(card).toHaveCount(1);
  await expect.poll(() => card.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(80);

  expect(storagePuts).toHaveLength(1);
  expect(storagePuts[0]!.url).toContain('X-Amz-Signature=');
  expect(storagePuts[0]!.headers['authorization']).toBeUndefined(); // the token is never sent to the storage

  await card.getByRole('button', { name: /^Like evidence by/ }).click();
  await expect(card.getByRole('button', { name: /^Like evidence by/ })).toHaveAttribute('aria-pressed', 'true');
  expect(await violations(page)).toEqual([]);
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
  await expect(watcher.getByRole('article')).toHaveCount(1);
  const before = feedRequests;

  await page.goto('/');
  await signIn(page, 'sign-in');
  await page.getByLabel('Image (JPEG, PNG or WebP, at most 5 MB)').setInputFiles({ name: 'second.png', mimeType: 'image/png', buffer: makePng(40, 30, [74, 222, 128]) });
  await page.getByLabel('Description').fill('A second angle of the same round');
  await page.getByRole('button', { name: 'Publish evidence' }).click();
  await expect(page.getByText('Evidence published.')).toBeVisible();

  await expect(watcher.getByRole('article')).toHaveCount(2);
  await expect(watcher.getByRole('article').first()).toContainText('A second angle');
  await expect(page.getByRole('article')).toHaveCount(2); // the author does not get a duplicate from the live event
  expect(feedRequests).toBe(before);
  await watcher.close();
});

test('the API and the storage refuse what the browser would never send', async ({ page, request }) => {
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
    const sign = async (body: object) => {
      const res = await fetch('/api/v2/media/sign', { method: 'POST', headers, body: JSON.stringify(body) });
      return { status: res.status, body: (await res.json()) as { uploadUrl: string } };
    };
    const tooBig = await sign({ mimeType: 'image/png', size: 5 * 1024 * 1024 + 1 });
    const gif = await sign({ mimeType: 'image/gif', size: 10 });
    const put = async (url: string, type: string, bytes: number) => (await fetch(url, { method: 'PUT', headers: { 'Content-Type': type }, body: new Uint8Array(bytes) })).status;
    const ok = await sign({ mimeType: 'image/png', size: 100 });
    const biggerThanSigned = await put(ok.body.uploadUrl, 'image/png', 5000);
    const otherType = await put(ok.body.uploadUrl, 'text/html', 100);
    const asSigned = await put(ok.body.uploadUrl, 'image/png', 100);
    return { tooBig: tooBig.status, gif: gif.status, biggerThanSigned, otherType, asSigned };
  });
  expect(result).toEqual({ tooBig: 400, gif: 400, biggerThanSigned: 403, otherType: 403, asSigned: 200 });
});

test('no sideways scrolling and targets of at least 44 px at three widths', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('article')).toHaveCount(2);
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      smallest: Math.round(Math.min(...[...document.querySelectorAll('button')].map((b) => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)))),
    }));
    expect(layout.scrollWidth, `${width}px`).toBe(layout.innerWidth);
    expect(layout.smallest, `${width}px`).toBeGreaterThanOrEqual(44);
  }
});

test('the browser bundle holds no server secret', () => {
  const assets = fileURLToPath(new URL('../../Ex_0/dist/assets/', import.meta.url));
  const bundle = readdirSync(assets).map((name) => readFileSync(join(assets, name), 'utf8')).join('\n');
  expect(bundle.length).toBeGreaterThan(1000);
  expect(bundle).toContain(PUSHER.key); // public on purpose
  expect(bundle).not.toContain(PUSHER.secret);
  expect(bundle).not.toContain(STORAGE.secretAccessKey);
  expect(bundle).not.toContain('S3_SECRET_ACCESS_KEY');
});

test.afterAll(() => {
  // requests that the tests make fail on purpose (401, 400, 403) are written by the browser as console errors
  const unexpected = problems.filter((line) => !/status of (400|401|403)/.test(line));
  expect(unexpected).toEqual([]);
});
