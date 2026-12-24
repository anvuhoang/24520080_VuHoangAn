// tests/e2e/hub.spec.ts — the hub in a real browser: every page for accessibility and layout, the sliding drawer, a real video
// upload and playback with the telemetry HUD, the live petition counter and tracker, the WebMCP consent gate, and the headers.
// It runs after feed.spec.ts on the same stack (serial), so it starts from the data that spec left.
import { expect, test, type Page } from '@playwright/test';
import { ADMIN, PORTS, WEB_ORIGIN } from './env.ts';
import { createUser, newVisitor, recordWebm, signInUi, subscribed, tokenFor, violations } from './helpers.ts';

test.describe.configure({ mode: 'serial' });

const stamp = Date.now();
const SIGNER = `signer-${stamp}@example.com`;
const SECOND = `second-${stamp}@example.com`;
const FAN = `fan-${stamp}@example.com`;
const problems: string[] = [];

test.beforeEach(({ page }) => {
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(`${message.type()}: ${message.text()} ${message.location().url}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
});

let dossierId = '';
test.beforeAll(async ({ request }) => {
  for (const email of [SIGNER, SECOND, FAN]) await createUser(request, email);
  const list = (await (await request.get('/api/v2/dossiers')).json()) as { _id: string }[];
  dossierId = list[0]?._id ?? '';
  expect(dossierId).toMatch(/^[0-9a-f]{24}$/);
});

const pages = (): [string, string][] => [
  ['evidence', '/'],
  ['reels', '/reels'],
  ['dossiers', '/dossiers'],
  ['dossier', `/dossier/${dossierId}`],
  ['tracker', '/tracker'],
];

test('every page has no accessibility violation at desktop and phone width', async ({ page }) => {
  for (const [name, path] of pages()) {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
      expect(await violations(page), `${name} at ${width}px`).toEqual([]);
    }
  }
});

test('no sideways scrolling and buttons of at least 44 px on every page at three widths', async ({ page }) => {
  for (const [name, path] of pages()) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        smallest: Math.round(Math.min(...[...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0).map((b) => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)))),
      }));
      expect(layout.scrollWidth, `${name} at ${width}px`).toBe(layout.innerWidth);
      expect(layout.smallest, `${name} at ${width}px`).toBeGreaterThanOrEqual(44);
    }
  }
});

test('the layout follows the container: links inline on a wide page, a sliding modal drawer on a narrow one', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/dossiers');
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Reels' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Menu' })).toBeHidden();

  await page.setViewportSize({ width: 375, height: 800 });
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Menu' });
  await expect(drawer).toBeVisible();
  expect(await violations(page)).toEqual([]);
  // modal: focus cannot leave it
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement === document.body || Boolean(document.activeElement?.closest('dialog')))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(menu).toBeFocused();

  await menu.click();
  await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Man Dan FC' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('streak tracker');
});

test('a reel: a real video goes straight to the storage, plays, and the telemetry HUD follows it', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().includes('/video/upload')) uploads.push(request.url());
  });
  await page.goto('/reels');
  await signInUi(page, SIGNER);
  const webm = await recordWebm(page);
  expect(webm.length).toBeGreaterThan(1000);

  await page.getByLabel(/^Video/).setInputFiles({ name: 'handcam.webm', mimeType: 'video/webm', buffer: webm });
  await page.getByLabel('Description').fill('Handcam POV of round 14');
  const telemetry = Array.from({ length: 30 }, (_, i) => ({ t: i * 0.05, x: Math.sin(i / 3) * 0.6, y: Math.cos(i / 3) * 0.4 }));
  await page.getByLabel(/Recoil telemetry/).setInputFiles({ name: 'telemetry.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(telemetry)) });
  await page.getByRole('button', { name: 'Publish reel' }).click();
  await expect(page.getByText('Reel published.')).toBeVisible();

  expect(uploads).toEqual([`http://127.0.0.1:${PORTS.cloudinary}/v1_1/demo-lab6/video/upload`]);
  const reel = page.getByRole('article').filter({ hasText: 'Handcam POV of round 14' });
  await expect(reel).toHaveCount(1);
  const video = reel.locator('video');
  await expect(video).toHaveAttribute('src', new RegExp(`^http://127\\.0\\.0\\.1:${PORTS.cloudinary}/video/upload/reels/`));
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(1); // the browser parsed the file

  await reel.getByRole('button', { name: /^Play reel by/ }).click();
  await expect(reel.getByRole('button', { name: /^Play reel by/ })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.2);
  const hud = reel.getByText(/HUD \d+ fps/);
  await expect(hud).toBeVisible();
  // the readout is refreshed twice a second: wait for the first measured value, then check it is a plausible frame rate
  const measured = async () => Number(/HUD (\d+) fps/.exec((await hud.textContent()) ?? '')?.[1] ?? 0);
  await expect.poll(measured, { timeout: 5000 }).toBeGreaterThanOrEqual(20); // the HUD loop's own frame rate in this browser, not a promise about the clip
  expect(await violations(page)).toEqual([]);

  await reel.getByRole('button', { name: /^Play reel by/ }).click();
  await expect(reel.getByRole('button', { name: /^Play reel by/ })).toHaveAttribute('aria-pressed', 'false');
  await expect(reel.getByText(/paused/)).toBeVisible();
});

test('a second visitor gets a reel live, and the storage refused a picture sent as a video', async ({ page, browser, request }) => {
  const watcher = await newVisitor(browser);
  const ready = subscribed(watcher);
  await watcher.goto(`${WEB_ORIGIN}/reels`);
  await ready;
  await expect(watcher.getByRole('article')).toHaveCount(1);

  const token = await tokenFor(request, SECOND);
  const headers = { Authorization: `Bearer ${token}` };
  const sign = await request.post('/api/v2/media/sign', { headers, data: { kind: 'video', mimeType: 'video/webm', size: 100 } });
  expect(sign.status()).toBe(200);
  const signed = (await sign.json()) as { uploadUrl: string; apiKey: string; timestamp: number; signature: string; publicId: string; allowedFormats: string };
  const picture = Buffer.from('89504e470d0a1a0a0000', 'hex');
  const refused = await request.post(signed.uploadUrl, {
    multipart: { api_key: signed.apiKey, timestamp: String(signed.timestamp), signature: signed.signature, public_id: signed.publicId, allowed_formats: signed.allowedFormats, file: { name: 'x.webm', mimeType: 'video/webm', buffer: picture } },
  });
  expect(refused.status()).toBe(400);

  const webm = await recordWebm(page.context().pages()[0] ?? page);
  const ok = await request.post(signed.uploadUrl, {
    multipart: { api_key: signed.apiKey, timestamp: String(signed.timestamp), signature: signed.signature, public_id: signed.publicId, allowed_formats: signed.allowedFormats, file: { name: 'x.webm', mimeType: 'video/webm', buffer: webm } },
  });
  expect(ok.status()).toBe(200);
  const created = await request.post('/api/v2/reels', { headers, data: { caption: 'Second angle, same round', publicId: signed.publicId, clientRequestId: crypto.randomUUID() } });
  expect(created.status()).toBe(201);
  await expect(watcher.getByRole('article')).toHaveCount(2);
  await expect(watcher.getByRole('article').first()).toContainText('Second angle');
  await watcher.close();
});

async function watchDossier(browser: import('@playwright/test').Browser) {
  const watcher = await newVisitor(browser);
  let reads = 0;
  watcher.on('request', (request) => {
    if (request.method() === 'GET' && request.url().includes('/api/v2/dossier')) reads += 1;
  });
  const ready = subscribed(watcher);
  await watcher.goto(`${WEB_ORIGIN}/dossier/${dossierId}`);
  await ready;
  await expect(watcher.getByRole('heading', { level: 1 })).toBeVisible();
  return { watcher, reads: () => reads };
}

test('the petition counter: one signature per person, and a second visitor sees it live without fetching again', async ({ page, browser }) => {
  const { watcher, reads } = await watchDossier(browser);
  const total = async (p: Page) => Number((await p.getByRole('status').filter({ hasText: /signatures?$/ }).locator('strong').textContent()) ?? NaN);
  const before = await total(watcher);
  const readsBefore = reads();

  await page.goto(`/dossier/${dossierId}`);
  await signInUi(page, SIGNER);
  await page.getByRole('button', { name: 'Sign the petition' }).click();
  await expect(page.getByText('Thank you. Your signature was counted.')).toBeVisible();
  expect(await total(page)).toBe(before + 1);
  await expect.poll(() => total(watcher)).toBe(before + 1);
  expect(reads()).toBe(readsBefore);

  await page.getByRole('button', { name: 'Sign the petition' }).click();
  await expect(page.getByText('You had already signed this petition.')).toBeVisible();
  expect(await total(page)).toBe(before + 1);
  expect(await violations(page)).toEqual([]);
  await watcher.close();
});

test('the tracker: an administrator records a result and every open page updates with no request', async ({ page, browser, request }) => {
  await page.goto('/tracker');
  await expect(page.getByText('2 defeats in a row')).toBeVisible();
  const gap = await page.getByText(/second from the bottom/).first().textContent();
  expect(gap).toBeTruthy();

  const watcher = await newVisitor(browser);
  let reads = 0;
  watcher.on('request', (r) => {
    if (r.method() === 'GET' && r.url().includes('/api/v2/tracker')) reads += 1;
  });
  const ready = subscribed(watcher);
  await watcher.goto(`${WEB_ORIGIN}/tracker`);
  await ready;
  await expect(watcher.getByText('2 defeats in a row')).toBeVisible();
  const readsBefore = reads;

  const admin = { Authorization: `Bearer ${await tokenFor(request, ADMIN.email, ADMIN.password)}` };
  const loss = await request.post('/api/v2/tracker/matches', { headers: admin, data: { date: '2026-04-05', opponent: 'Lowmoor', home: true, goalsFor: 0, goalsAgainst: 1 } });
  expect(loss.status()).toBe(201);
  await expect(watcher.getByText('3 defeats in a row')).toBeVisible();
  await expect(page.getByText('3 defeats in a row')).toBeVisible();

  const win = await request.post('/api/v2/tracker/matches', { headers: admin, data: { date: '2026-04-12', opponent: 'Riverside', home: false, goalsFor: 3, goalsAgainst: 0 } });
  expect(win.status()).toBe(201);
  await expect(watcher.getByText('No current losing streak')).toBeVisible();
  expect(reads).toBe(readsBefore);
  expect(await violations(watcher)).toEqual([]);
  await watcher.close();
});

test('a fan reacts to the latest match and a second visitor sees the story live; a non-administrator cannot record a result', async ({ page, browser, request }) => {
  const watcher = await newVisitor(browser);
  const ready = subscribed(watcher);
  await watcher.goto(`${WEB_ORIGIN}/tracker`);
  await ready;

  await page.goto('/tracker');
  await signInUi(page, FAN);
  await page.getByLabel('Your name').fill('Linh');
  await page.getByLabel(/Your reaction/).fill('Third straight loss. Enough.');
  await page.getByRole('button', { name: 'Post reaction' }).click();
  await expect(page.getByText('Third straight loss. Enough.')).toBeVisible();
  await expect(watcher.getByText('Third straight loss. Enough.')).toBeVisible();
  await expect(page.getByText('Third straight loss. Enough.')).toHaveCount(1); // the author gets no duplicate from the live event

  const notAdmin = await request.post('/api/v2/tracker/matches', { headers: { Authorization: `Bearer ${await tokenFor(request, FAN)}` }, data: { date: '2026-05-01', opponent: 'Lowmoor', home: true, goalsFor: 0, goalsAgainst: 1 } });
  expect(notAdmin.status()).toBe(403);
  const noToken = await request.post('/api/v2/dossiers/' + dossierId + '/sign');
  expect(noToken.status()).toBe(401);
  await watcher.close();
});

test.describe('WebMCP', () => {
  // a stand-in for the browser's modelContext, installed before the page's own scripts run
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const tools: Record<string, { execute: (input: unknown, agent?: unknown) => Promise<{ content: { text: string }[]; isError?: boolean }> }> = {};
      (window as unknown as { __tools: typeof tools }).__tools = tools;
      (document as unknown as { modelContext: unknown }).modelContext = {
        registerTool(tool: { name: string; execute: (typeof tools)[string]['execute'] }, options?: { signal?: AbortSignal }) {
          tools[tool.name] = tool;
          options?.signal?.addEventListener('abort', () => Reflect.deleteProperty(tools, tool.name));
        },
      };
    });
  });
  const call = (page: Page, name: string, input: unknown) =>
    page.evaluate(([n, i]) => (window as unknown as { __tools: Record<string, { execute: (x: unknown) => Promise<{ content: { text: string }[]; isError?: boolean }> }> }).__tools[n as string]!.execute(i), [name, input] as const);

  test('registers its tools; the write waits for a person, and Deny writes nothing', async ({ page }) => {
    await page.goto(`/dossier/${dossierId}`);
    await signInUi(page, SECOND);
    await expect.poll(() => page.evaluate(() => Object.keys((window as unknown as { __tools: object }).__tools).sort())).toEqual(['get_latest_evidence', 'get_losing_streak', 'list_dossiers', 'sign_petition']);
    const listed = await call(page, 'list_dossiers', {});
    const before = (JSON.parse(listed.content[0]!.text) as { signatures: number }[])[0]!.signatures;

    const pending = page.evaluate(([i]) => (window as unknown as { __tools: Record<string, { execute: (x: unknown) => Promise<{ content: { text: string }[]; isError?: boolean }> }> }).__tools['sign_petition']!.execute(i), [{ dossierId }] as const);
    const dialog = page.getByRole('dialog', { name: 'An agent asks for your permission' });
    await expect(dialog).toBeVisible();
    expect(await violations(page)).toEqual([]);
    await dialog.getByRole('button', { name: 'Deny' }).click();
    const denied = await pending;
    expect(denied.isError).toBe(true);
    expect(denied.content[0]!.text).toBe('The person declined. Nothing was signed.');
    expect(Number(await page.getByRole('status').filter({ hasText: /signatures?$/ }).locator('strong').textContent())).toBe(before);
  });

  test('Allow signs once, and an input of the wrong shape is refused before any dialog', async ({ page }) => {
    await page.goto(`/dossier/${dossierId}`);
    await signInUi(page, SECOND);
    await expect.poll(() => page.evaluate(() => Object.keys((window as unknown as { __tools: object }).__tools).length)).toBe(4);
    const bad = await call(page, 'sign_petition', { dossierId: 'nope' });
    expect(bad.isError).toBe(true);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const before = Number(await page.getByRole('status').filter({ hasText: /signatures?$/ }).locator('strong').textContent());
    const pending = page.evaluate(([i]) => (window as unknown as { __tools: Record<string, { execute: (x: unknown) => Promise<{ content: { text: string }[] }> }> }).__tools['sign_petition']!.execute(i), [{ dossierId }] as const);
    await page.getByRole('dialog').getByRole('button', { name: 'Allow' }).click();
    expect((await pending).content[0]!.text).toBe('Thank you. Your signature was counted.');
    await expect(page.getByRole('status').filter({ hasText: /signatures?$/ }).locator('strong')).toHaveText(String(before + 1));
  });
});

test('the security headers, the CORS allowlist, llms.txt and the JSON 404', async ({ request }) => {
  const home = await request.get('/');
  const csp = home.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("script-src 'self'");
  expect(csp).not.toContain('unsafe-inline');
  expect(csp).not.toContain('unsafe-eval');
  expect(csp).toContain("frame-ancestors 'none'");
  expect(home.headers()['x-content-type-options']).toBe('nosniff');
  expect(home.headers()['referrer-policy']).toBe('no-referrer');
  expect(home.headers()['strict-transport-security']).toBeUndefined(); // only in production, where the site is https

  const allowed = await request.get('/api/health', { headers: { Origin: WEB_ORIGIN } });
  expect(allowed.headers()['access-control-allow-origin']).toBe(WEB_ORIGIN);
  const evil = await request.get('/api/health', { headers: { Origin: 'https://evil.example' } });
  // the server names the ONE origin it allows; a browser at another origin therefore refuses the answer. Never '*', never the caller's own.
  expect(evil.headers()['access-control-allow-origin']).toBe(WEB_ORIGIN);
  expect(evil.headers()['access-control-allow-origin']).not.toBe('https://evil.example');

  const llms = await request.get('/llms.txt');
  expect(llms.status()).toBe(200);
  expect(await llms.text()).toContain('sign_petition');
  const missing = await request.get('/api/v2/nothing');
  expect(missing.status()).toBe(404);
  expect(missing.headers()['content-type']).toContain('application/json');
});

test('the page really enforces its Content-Security-Policy: an injected inline script does not run', async ({ page }) => {
  const violationsSeen: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => ((window as unknown as { __csp: string[] }).__csp ??= []).push(event.violatedDirective));
  });
  await page.goto('/');
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.__injected = true';
    document.body.append(script);
  });
  expect(await page.evaluate(() => (window as unknown as { __injected?: boolean }).__injected)).toBeUndefined();
  violationsSeen.push(...(await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])));
  expect(violationsSeen.some((d) => d.startsWith('script-src'))).toBe(true);
  // that violation is the point of the test: it is not an unexpected console message
  for (let i = problems.length - 1; i >= 0; i--) if (/Content Security Policy|script-src/.test(problems[i] ?? '')) problems.splice(i, 1);
});

test.afterAll(() => {
  // requests that the tests make fail on purpose (401, 400, 403, 404) are written by the browser as console errors
  const unexpected = problems.filter((line) => !/status of (400|401|403|404|500)/.test(line));
  expect(unexpected).toEqual([]);
});
