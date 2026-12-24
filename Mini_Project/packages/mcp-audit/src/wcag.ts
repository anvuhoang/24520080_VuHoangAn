// packages/mcp-audit/src/wcag.ts — audit_wcag_route: opens a page in a headless browser, takes its accessibility tree (the ARIA
// snapshot of Playwright: the tree a screen reader is given) and reports what a reader could not use.
//   parseSnapshot   is pure: it reads the text of the snapshot, so it is tested without a browser;
//   auditRoute      launches the browser, limited to the pages allowed by url.ts.
// page.accessibility.snapshot() (the call in the slide) was removed from Playwright; locator.ariaSnapshot() replaces it.
import { chromium } from 'playwright';
import { checkUrl } from './url.ts';

export interface Violation {
  rule: string;
  message: string;
  role?: string;
  name?: string;
  level?: number;
}

const NEEDS_NAME: Record<string, { rule: string; message: string }> = {
  button: { rule: 'unnamed-button', message: 'A button has no accessible name: a screen reader says only "button".' },
  link: { rule: 'unnamed-link', message: 'A link has no accessible name: a screen reader says only "link".' },
  img: { rule: 'img-without-alt', message: 'An image has no text alternative (alt).' },
};
const CONTROLS = new Set(['textbox', 'combobox', 'checkbox', 'radio', 'searchbox', 'slider', 'spinbutton', 'switch', 'listbox']);

// "- button "Save" [pressed]: Save"   ->  role button, name Save, attributes [pressed]
// "- link:"                          ->  role link, no name
const LINE = /^\s*- ([a-z]+)(?: "((?:[^"\\]|\\.)*)")?((?: \[[^\]]+\])*)(?::.*)?$/;

export function parseSnapshot(snapshot: string): Violation[] {
  const violations: Violation[] = [];
  let previousLevel = 0;
  let h1 = 0;
  for (const line of snapshot.split(/\r?\n/)) {
    const match = LINE.exec(line);
    if (!match) continue;
    const role = match[1] as string;
    const name = match[2]?.replace(/\\(.)/g, '$1');
    const attributes = match[3] ?? '';

    if (role === 'heading') {
      const level = Number(/\[level=(\d)\]/.exec(attributes)?.[1] ?? 0);
      if (level === 1) h1 += 1;
      if (level > previousLevel + 1 && previousLevel > 0) {
        violations.push({ rule: 'heading-skip', role, level, ...(name ? { name } : {}), message: `A heading jumps from level ${previousLevel} to level ${level}.` });
      }
      if (name === undefined || name.trim() === '') violations.push({ rule: 'empty-heading', role, level, message: 'A heading has no text.' });
      previousLevel = level;
      continue;
    }
    const needsName = NEEDS_NAME[role];
    if (needsName && (name === undefined || name.trim() === '')) violations.push({ rule: needsName.rule, role, message: needsName.message });
    if (CONTROLS.has(role) && (name === undefined || name.trim() === '')) {
      violations.push({ rule: 'unlabeled-control', role, message: `A ${role} has no label: a screen reader cannot say what to type or choose.` });
    }
  }
  if (h1 === 0) violations.push({ rule: 'missing-h1', message: 'The page has no level-1 heading.' });
  if (h1 > 1) violations.push({ rule: 'multiple-h1', message: `The page has ${h1} level-1 headings.` });
  return violations;
}

export interface RouteAudit {
  url: string;
  title: string;
  lang: string | null;
  violations: Violation[];
}

export interface RouteOptions {
  hosts?: readonly string[];
  // 'chrome' to use the installed Chrome; empty: the Chromium that Playwright installs (what CI has)
  channel?: string | undefined;
  timeoutMs?: number;
}

export async function auditRoute(rawUrl: string, { hosts, channel = process.env['AUDIT_BROWSER_CHANNEL'] || undefined, timeoutMs = 15_000 }: RouteOptions = {}): Promise<RouteAudit> {
  const url = checkUrl(rawUrl, hosts);
  const browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    // The page cannot make the browser reach anywhere the owner did not allow: a redirect, an iframe, a script, an image.
    await context.route('**/*', async (route) => {
      try {
        checkUrl(route.request().url(), hosts);
      } catch {
        await route.abort('blockedbyclient');
        return;
      }
      await route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(timeoutMs);
    const response = await page.goto(url.href, { waitUntil: 'load', timeout: timeoutMs });
    // Some browsers refuse an error page, others show it: an error page is never audited as if it were the page that was asked for
    if (response && response.status() >= 400) throw new Error(`The page answered HTTP ${response.status()}.`);
    const title = await page.title();
    const lang = await page.locator('html').getAttribute('lang');
    const violations = parseSnapshot(await page.locator('body').ariaSnapshot());
    if (title.trim() === '') violations.push({ rule: 'missing-title', message: 'The page has no <title>.' });
    if (lang === null || lang.trim() === '') violations.push({ rule: 'missing-lang', message: 'The <html> element has no lang attribute.' });
    return { url: page.url(), title, lang, violations };
  } finally {
    await browser.close();
  }
}
