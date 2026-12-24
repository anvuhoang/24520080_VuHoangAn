// Homework/Hw_6/e2e/tracker.spec.ts — a real browser against the built app served by the real API.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { ADMIN_TOKEN, ORIGIN } from './env.ts';

const record = (request: APIRequestContext, body: object, token = ADMIN_TOKEN) =>
  request.post(`${ORIGIN}/api/matches`, { data: body, headers: { Authorization: `Bearer ${token}` } });
// one server for all tests, and the streak follows the dates: every result gets a later day than the one before
let day = Date.UTC(2027, 0, 1);
const nextDate = () => new Date((day += 86_400_000)).toISOString().slice(0, 10);
const defeat = () => ({ date: nextDate(), opponent: 'Eastbridge', home: true, goalsFor: 0, goalsAgainst: 1 });

// the tests share one server, so each one starts from a known streak: a win resets it to 0
test.beforeEach(async ({ request }) => {
  const response = await record(request, { date: nextDate(), opponent: 'Lowmoor', home: false, goalsFor: 1, goalsAgainst: 0 });
  expect(response.status()).toBe(201);
});

test('the page shows the live streak; a recorded defeat updates it with no reload', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('/');
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  await expect(page.getByText('No current losing streak')).toBeVisible();

  await record(request, defeat());
  await expect(page.getByText('1 defeat in a row')).toBeVisible();
  await record(request, defeat());
  await expect(page.getByText('2 defeats in a row')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a second visitor sees a result at the same moment', async ({ browser, request }) => {
  const first = await (await browser.newContext()).newPage();
  const second = await (await browser.newContext()).newPage();
  await first.goto('/');
  await second.goto('/');
  await expect(second.getByText('Live', { exact: true })).toBeVisible();
  await record(request, defeat());
  await expect(first.getByText('1 defeat in a row')).toBeVisible();
  await expect(second.getByText('1 defeat in a row')).toBeVisible();
});

test('the standings gap changes with the result', async ({ page, request }) => {
  await page.goto('/');
  const gap = page.getByRole('status').filter({ hasText: 'second from the bottom' });
  await expect(gap).toBeVisible();
  const before = await gap.innerText();
  await record(request, { date: nextDate(), opponent: 'Kingsmere', home: true, goalsFor: 3, goalsAgainst: 0 });
  await expect(gap).not.toHaveText(before);
});

test('a fan posts a reaction and sees it in the stories, also on another screen', async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage();
  await other.goto('/');
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Your name' }).fill('Ân');
  await page.getByRole('radio', { name: 'Hopeful' }).check({ force: true });
  await page.getByRole('textbox', { name: /Your reaction/ }).fill('Next week is ours.');
  await page.getByRole('button', { name: 'Post reaction' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Next week is ours.' })).toBeVisible();
  await expect(other.getByRole('listitem').filter({ hasText: 'Next week is ours.' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Your name' })).toHaveValue('');
});

test('an empty form shows errors and sends nothing', async ({ page }) => {
  let sent = 0;
  page.on('request', (r) => r.url().endsWith('/api/reactions') && sent++);
  await page.goto('/');
  await page.getByRole('button', { name: 'Post reaction' }).click();
  await expect(page.getByText('Enter your name.')).toBeVisible();
  expect(sent).toBe(0);
});

test('recording a result needs the token', async ({ request }) => {
  expect((await record(request, defeat(), 'wrong-token-wrong-token')).status()).toBe(401);
});

test('no accessibility violations (axe, WCAG 2.2 AA tags) and 44 px targets', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  const button = await page.getByRole('button', { name: 'Post reaction' }).boundingBox();
  expect(button!.height).toBeGreaterThanOrEqual(44);
  for (const radio of await page.locator('label:has(input[type=radio])').all()) {
    const box = (await radio.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
});

test('the bundle holds no secret, and without a DSN nothing is sent to Sentry', async ({ page, request }) => {
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  await page.goto('/');
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  expect([...hosts]).toEqual([new URL(ORIGIN).host]);
  const html = await (await request.get(ORIGIN)).text();
  const scripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]!);
  expect(scripts.length).toBeGreaterThan(0);
  for (const src of scripts) expect(await (await request.get(ORIGIN + src)).text()).not.toContain(ADMIN_TOKEN);
});
