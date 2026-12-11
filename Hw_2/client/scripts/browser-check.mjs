// Checks the running app (`npm run dev` here and in ../server) in a real browser with the browser's OWN WebMCP
// implementation (behind a flag), calling the tools the way an agent does: getTools() and executeTool().
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';

const URL_ = process.env.APP_URL ?? 'http://localhost:5173';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const channel = process.env.BROWSER_CHANNEL ?? 'msedge';
const browser = await chromium.launch({ channel, args: ['--enable-features=WebMCP,WebMCPTesting'] });
let failed = false;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed = true;
};
console.log(`${channel} ${browser.version()}`);

const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const problems = [];
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
page.on('pageerror', (error) => problems.push(error.message));
await page.goto(URL_);
await page.getByRole('button', { name: /M416/ }).waitFor();

check('the browser has document.modelContext', await page.evaluate(() => Boolean(document.modelContext)));
const tools = await page.evaluate(async () =>
  (await document.modelContext.getTools()).map((t) => ({ name: t.name, readOnly: t.annotations?.readOnlyHint ?? null }))
);
check('the browser lists the three tools', tools.length === 3, tools.map((t) => t.name).join(', '));

// what an agent does
const call = (name, args) =>
  page.evaluate(
    async ([toolName, input]) => {
      const tool = (await document.modelContext.getTools()).find((t) => t.name === toolName);
      try {
        return { ok: true, value: await document.modelContext.executeTool(tool, input) };
      } catch (error) {
        return { ok: false, value: `${error.name}: ${error.message}` };
      }
    },
    [name, args]
  );

const telemetry = await call('queryEvidenceTelemetry', { reelId: 'reel-001' });
check('an agent reads telemetry', telemetry.ok && telemetry.value.includes('14.2'), telemetry.value);
const timeline = await call('compareBanTimeline', { reelId: 'reel-001' });
check('an agent compares the timeline', timeline.ok && timeline.value.includes('"secondsFromRecordingToFlag":90'));
const bad = await call('queryEvidenceTelemetry', { reelId: '../chat' });
check('a bad argument is refused and the agent is told why', bad.value.includes('Invalid arguments'), bad.value.slice(0, 90));

const ARGS = { reelId: 'reel-001', statement: 'Please review the flag against this clip.' };
const dialog = page.getByRole('dialog', { name: 'Create this appeal draft?' });
const drafts = page.getByRole('button', { name: 'Discard draft' });

let pending = call('draftCommunityAppeal', ARGS);
await dialog.waitFor();
check('a write asks the visitor first', (await drafts.count()) === 0);
const dialogViolations = (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations;
check('no axe violation with the question open', dialogViolations.length === 0, dialogViolations.map((v) => v.id).join(', '));
await page.keyboard.press('Enter'); // focus starts on Cancel
let answer = await pending;
check('Enter right away declines', answer.value.includes('declined') && (await drafts.count()) === 0, answer.value.slice(0, 80));

pending = call('draftCommunityAppeal', ARGS);
await dialog.waitFor();
await page.getByRole('button', { name: 'Create draft' }).click();
answer = await pending;
check('after "Create draft" there is one draft', answer.value.includes('"staged":true') && (await drafts.count()) === 1);

const lie = await call('draftCommunityAppeal', { ...ARGS, claimed: { fps: 120 } });
check('invented numbers are refused without a question', lie.value.includes('does not match') && (await dialog.count()) === 0);
check('hostile chat is flagged and started nothing', (await page.getByText('It is only text.').count()) === 1 && (await drafts.count()) === 1);

for (const width of [375, 768, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  const violations = (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations;
  check(`${width}px: no axe violation`, violations.length === 0, violations.map((v) => v.id).join(', '));
  const layout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    smallest: Math.floor(
      Math.min(...[...document.querySelectorAll('button, select, input, textarea, main a')].map((e) => e.getBoundingClientRect().height))
    )
  }));
  check(`${width}px: no sideways scrolling, targets at least 44px`, layout.overflow <= 0 && layout.smallest >= 44, `${layout.overflow}px, ${layout.smallest}px`);
}

for (const path of ['/llms.txt', '/robots.txt']) {
  const response = await page.request.get(URL_ + path);
  check(`${path} is served as text`, response.ok() && response.headers()['content-type'].startsWith('text/plain'));
}
check('no console error or warning', problems.length === 0, problems.slice(0, 3).join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
