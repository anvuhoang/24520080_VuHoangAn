// The built app in real Microsoft Edge, two people at once: sign-in through the Auth emulator, live delivery,
// one WebSocket, the container-query drawer, axe and Lighthouse. Starts and stops its own stack.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import lighthouse from 'lighthouse';
import { chromium } from 'playwright';
import { BASE, startStack } from './stack.mjs';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const DEBUG_PORT = 9333;
const problems = [];
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed += 1;
};

const axe = async (page, name) => {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  check(`${name}: no axe violation`, violations.length === 0, violations.map((v) => `${v.id} ${v.nodes[0]?.target}`).join('; '));
};

async function watch(page, who) {
  const sockets = [];
  page.on('websocket', (socket) => sockets.push(socket));
  page.on('console', (message) => ['error', 'warning'].includes(message.type()) && problems.push(`${who}: ${message.text()}`));
  page.on('pageerror', (error) => problems.push(`${who}: ${error.message}`));
  return sockets;
}

async function signIn(page, name) {
  await page.goto(BASE);
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: 'Sign in with Google' }).click()
  ]);
  // the emulator's popup can show its button before it listens to it, so ask again until the form is there
  await popup.waitForLoadState('load');
  const generate = popup.getByRole('button', { name: /auto-generate/i });
  for (let attempt = 0; attempt < 20 && !(await generate.isVisible()); attempt += 1) {
    await popup.getByText('Add new account').click({ timeout: 2000 }).catch(() => {});
    await popup.waitForTimeout(500);
  }
  await generate.click();
  await popup.getByLabel(/display name/i).fill(name);
  await popup.getByRole('button', { name: /^sign in with google/i }).click();
  await page.getByText(`Signed in as ${name}`).waitFor();
  await page.getByText('Live', { exact: true }).waitFor();
}

const texts = (page) => page.locator('.chat-bubble .chat-text').allTextContents();
const input = (page) => page.locator('#message');
async function say(page, text) {
  await input(page).fill(text);
  await input(page).press('Enter');
  await page.waitForFunction(() => document.querySelector('#message').value === '');
}
const until = (fn, timeout = 15_000) =>
  new Promise((resolve) => {
    const end = Date.now() + timeout;
    const poll = async () => ((await fn()) ? resolve(true) : Date.now() > end ? resolve(false) : setTimeout(poll, 100));
    poll();
  });

const profile = await mkdtemp(join(tmpdir(), 'lab5-hw3-edge-'));
const stack = await startStack({ quiet: true });
let first;
let browser;
try {
  const noToken = await fetch(`${BASE}/api/rooms/appeal/messages`);
  const badToken = await fetch(`${BASE}/api/rooms/appeal/messages`, {
    method: 'POST',
    headers: { Authorization: 'Bearer aaa.bbb.ccc', 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'x', clientId: 'client-id-1' })
  });
  check('no token and a bad token are 401', noToken.status === 401 && badToken.status === 401, `${noToken.status}, ${badToken.status}`);

  first = await chromium.launchPersistentContext(profile, {
    channel: 'msedge',
    viewport: { width: 1280, height: 900 },
    args: [`--remote-debugging-port=${DEBUG_PORT}`]
  });
  browser = await chromium.launch({ channel: 'msedge' });
  const second = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const khiem = first.pages()[0] ?? (await first.newPage());
  const huong = await second.newPage();
  const khiemSockets = await watch(khiem, 'Khiem');
  const huongSockets = await watch(huong, 'Huong');

  await khiem.goto(BASE);
  await khiem.getByRole('button', { name: 'Sign in with Google' }).waitFor();
  await axe(khiem, 'signed out');
  check('no WebSocket before sign-in', khiemSockets.length === 0);

  await signIn(khiem, 'Khiem');
  await signIn(huong, 'Huong Giang');
  check('Google sign-in works for two people', true);

  const sent = Array.from({ length: 20 }, (_, index) => `message ${index + 1}`);
  for (const text of sent) await say(khiem, text);
  const arrived = await until(async () => (await texts(huong)).length === 20);
  check('the other person gets all 20 messages live, in order', arrived && (await texts(huong)).join() === sent.join());
  check('the sender sees each message once', (await texts(khiem)).join() === sent.join());
  const open = (sockets) => sockets.filter((socket) => !socket.isClosed()).length;
  check(
    'exactly 1 WebSocket in each page after 20 messages',
    khiemSockets.length === 1 && huongSockets.length === 1,
    `created ${khiemSockets.length} and ${huongSockets.length}`
  );
  await axe(huong, 'with messages');

  await khiem.getByRole('button', { name: /Hen Ho/ }).click();
  await huong.getByRole('button', { name: /Hen Ho/ }).click();
  await khiem.getByText('No messages yet.').waitFor();
  await say(huong, 'tactical only');
  await until(async () => (await texts(khiem)).includes('tactical only'));
  check('the second room gets its own messages only', (await texts(khiem)).join() === 'tactical only');
  check('switching rooms opens no new WebSocket', khiemSockets.length === 1 && open(khiemSockets) === 1);

  await khiem.reload();
  await khiem.getByText('message 20', { exact: true }).waitFor();
  check('after a reload the history and the sign-in are still there', (await texts(khiem)).length === 20);

  const drawer = huong.locator('#room-drawer');
  const toggle = huong.getByRole('button', { name: 'Rooms', exact: true });
  check('wide: the drawer is a side column without a toggle', (await drawer.isVisible()) && !(await toggle.isVisible()));
  await huong.setViewportSize({ width: 375, height: 740 });
  check('narrow: the drawer is closed behind a toggle', !(await drawer.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false');
  await axe(huong, '375px, drawer closed');
  await toggle.click();
  check('the toggle opens it and says so', (await drawer.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'true');
  await axe(huong, '375px, drawer open');
  await huong.keyboard.press('Escape');
  check('Escape closes it and keeps the focus on the toggle', !(await drawer.isVisible()) && (await toggle.evaluate((el) => el === document.activeElement)));

  for (const width of [375, 768, 1440]) {
    await huong.setViewportSize({ width, height: 800 });
    const layout = await huong.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      smallest: Math.min(
        ...[...document.querySelectorAll('button, input')]
          .filter((el) => el.checkVisibility())
          .map((el) => Math.floor(Math.min(el.getBoundingClientRect().width, el.getBoundingClientRect().height)))
      )
    }));
    check(`${width}px: no sideways scrolling, targets at least 44px`, layout.overflow <= 0 && layout.smallest >= 44, `${layout.overflow}px, ${layout.smallest}px`);
    await axe(huong, `${width}px`);
  }

  const contrast = await huong.locator('.chat-bubble').first().evaluate((bubble) => {
    const luminance = (color) => {
      const [r, g, b] = color.match(/\d+/g).map((value) => {
        const channel = value / 255;
        return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const background = luminance(getComputedStyle(bubble).backgroundColor);
    return Math.min(
      ...[...bubble.querySelectorAll('.chat-meta, .chat-text')].map(
        (el) => (luminance(getComputedStyle(el).color) + 0.05) / (background + 0.05)
      )
    );
  });
  check('bubble text contrast is at least 4.5:1', contrast >= 4.5, `${contrast.toFixed(1)}:1`);

  const khiemSocket = khiemSockets.at(-1);
  await khiem.getByRole('button', { name: 'Sign out' }).click();
  check('signing out closes the WebSocket', await until(() => khiemSocket.isClosed()));
  check('no console error or warning', problems.length === 0, problems.slice(0, 3).join(' | '));

  // Lighthouse opens its own tab in the same profile, so it measures the signed-in page
  await signIn(khiem, 'Khiem');
  await say(khiem, 'for the audit');
  for (const formFactor of ['mobile', 'desktop']) {
    const { lhr } = await lighthouse(BASE, {
      port: DEBUG_PORT,
      output: 'json',
      logLevel: 'error',
      onlyCategories: ['accessibility'],
      disableStorageReset: true,
      formFactor,
      screenEmulation: formFactor === 'desktop' ? { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1 } : undefined
    });
    const score = Math.round(lhr.categories.accessibility.score * 100);
    const signedIn = lhr.audits['label']?.score === 1; // the message field exists only when signed in
    check(`Lighthouse accessibility, ${formFactor}, signed in`, score >= 95 && signedIn, `${score}`);
  }
} catch (error) {
  failed += 1;
  console.error(error);
} finally {
  await first?.close();
  await browser?.close();
  await stack.stop();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
process.exit(failed === 0 ? 0 : 1);
