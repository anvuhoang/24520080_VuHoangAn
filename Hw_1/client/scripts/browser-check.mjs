// Checks the running app (`npm run dev` here and in ../server) in a real browser.   npm run check:browser
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';

const URL_ = process.env.APP_URL ?? 'http://localhost:5173';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge' });
const problems = [];
let failed = false;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed = true;
};

for (const width of [375, 768, 1440]) {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  const page = await context.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.text().includes('409') && problems.push(m.text()));
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto(URL_);
  await page.getByRole('article').first().waitFor();
  const violations = (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations;
  check(`${width}px: no axe violation`, violations.length === 0, violations.map((v) => v.id).join(', '));
  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    smallest: Math.floor(
      Math.min(...[...document.querySelectorAll('button, summary')].map((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)))
    )
  }));
  check(`${width}px: no sideways scrolling`, layout.overflow <= 0, `${layout.overflow}px`);
  check(`${width}px: targets at least 44px`, layout.smallest >= 44, `smallest ${layout.smallest}px`);
  await context.close();
}

const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
await page.goto(URL_);
const cards = page.getByRole('article');
const feed = page.getByRole('region', { name: 'Reels' });
const states = () => page.locator('video').evaluateAll((videos) => videos.map((v) => !v.paused));
const settle = () => page.waitForTimeout(900);

await cards.first().scrollIntoViewIfNeeded();
await feed.evaluate((element) => element.scrollIntoView());
await settle();
let playing = await states();
check('the first reel plays by itself and only it', playing[0] && playing.filter(Boolean).length === 1, JSON.stringify(playing));
const t0 = await page.locator('video').first().evaluate((v) => v.currentTime);
await page.waitForTimeout(600);
check('its picture really advances', (await page.locator('video').first().evaluate((v) => v.currentTime)) !== t0);

await feed.evaluate((element) => element.scrollBy(0, element.clientHeight));
await settle();
playing = await states();
check('after one snap the second plays and the first is paused', playing[1] && !playing[0], JSON.stringify(playing));
const snapped = await feed.evaluate((element) => element.scrollTop % element.clientHeight);
check('the feed snaps to a whole reel', Math.abs(snapped) <= 1, `offset ${snapped}px`);

const second = cards.nth(1);
await second.getByRole('button', { name: /^Sign appeal/ }).click();
await second.getByText('Signature recorded.').waitFor();
check('signing is recorded', (await second.getByRole('button', { name: /^Signed/ }).getAttribute('aria-pressed')) === 'true');
await page.reload();
await page.getByRole('article').first().waitFor();
check('it is still signed after a reload', (await cards.nth(1).getByRole('button', { name: /^Signed/ }).count()) === 1);
const id = await page.evaluate(async () => (await (await fetch('/api/v2/reels')).json())[1]._id);
const again = await page.evaluate(async (reelId) => (await fetch(`/api/v2/reels/${reelId}/signatures`, { method: 'POST' })).status, id);
check('a second signature from the same browser is 409', again === 409, `status ${again}`);
await context.close();

const calm = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
const quiet = await calm.newPage();
await quiet.goto(URL_);
await quiet.getByRole('article').first().waitFor();
await quiet.getByRole('region', { name: 'Reels' }).evaluate((element) => element.scrollIntoView());
await quiet.waitForTimeout(900);
check('with reduced motion nothing plays by itself', (await quiet.locator('video').evaluateAll((v) => v.every((x) => x.paused))));
await calm.close();

check('no console error or warning', problems.length === 0, problems.slice(0, 3).join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
