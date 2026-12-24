// packages/mcp-audit/tests/wcag.test.ts — audit_wcag_route: the reading of the accessibility tree (pure), the list of pages the browser
// may open, and a real headless browser on pages served from this machine.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkUrl, UrlError } from '../src/url.ts';
import { auditRoute, parseSnapshot } from '../src/wcag.ts';
import { BAD_RULES, servePages, type Pages } from './pages.ts';

const rules = (snapshot: string) => parseSnapshot(snapshot).map((v) => v.rule).sort();

describe('parseSnapshot', () => {
  it('is silent on a page a reader can use', () => {
    const tree = ['- heading "Evidence" [level=1]', '- heading "Latest" [level=2]', '- button "Like"', '- link "About":', '  - /url: /about', '- img "The replay"', '- textbox "Description"'].join('\n');
    expect(parseSnapshot(tree)).toEqual([]);
  });

  it('finds a button, a link and a form control without a name', () => {
    const tree = ['- heading "A" [level=1]', '- button', '- link:', '  - /url: /x', '- textbox', '- combobox', '- checkbox'].join('\n');
    expect(rules(tree)).toEqual(['unlabeled-control', 'unlabeled-control', 'unlabeled-control', 'unnamed-button', 'unnamed-link']);
  });

  it('finds an image without alt, and does not complain about one that has a text', () => {
    expect(rules('- heading "A" [level=1]\n- img\n- img "Described"')).toEqual(['img-without-alt']);
  });

  it('reads the name of a control that has content after it ("button "Named": x")', () => {
    expect(parseSnapshot('- heading "A" [level=1]\n- button "Named": x')).toEqual([]);
  });

  it('wants exactly one level-1 heading', () => {
    expect(rules('- heading "Sub" [level=2]')).toEqual(['missing-h1']);
    expect(rules('- heading "One" [level=1]\n- heading "Two" [level=1]')).toEqual(['multiple-h1']);
  });

  it('reports a jump of heading level, going down, but not a step back up', () => {
    expect(rules('- heading "A" [level=1]\n- heading "B" [level=3]')).toEqual(['heading-skip']);
    expect(rules('- heading "A" [level=1]\n- heading "B" [level=2]\n- heading "C" [level=3]\n- heading "D" [level=2]')).toEqual([]);
  });

  it('reports a heading with no text', () => {
    expect(rules('- heading [level=1]')).toContain('empty-heading');
  });

  it('keeps the text of a name that holds quotes', () => {
    expect(parseSnapshot('- heading "A" [level=1]\n- button "Say \\"hi\\""')).toEqual([]);
  });

  it('does not take a line of plain text for a control', () => {
    expect(parseSnapshot('- heading "A" [level=1]\n- text: button without a name')).toEqual([]);
  });
});

describe('checkUrl', () => {
  it.each(['file://localhost/etc/passwd', 'file://127.0.0.1/C:/Windows/win.ini', 'ftp://localhost/x', 'javascript://localhost/%0Aalert(1)'])('refuses the scheme of %s even on an allowed host', (url) => {
    expect(() => checkUrl(url)).toThrow(/Only http and https/);
  });
  it.each(['http://localhost:5173/', 'http://127.0.0.1:3000/a?b=1', 'https://localhost/', 'http://[::1]:8080/'])('allows %s', (url) => {
    expect(checkUrl(url).href).toBe(new URL(url).href);
  });

  it.each([
    ['another host', 'https://example.com/'],
    ['a cloud metadata address', 'http://169.254.169.254/latest/meta-data/'],
    ['a private network address', 'http://192.168.1.1/'],
    ['a file', 'file:///C:/Windows/win.ini'],
    ['javascript:', 'javascript:alert(1)'],
    ['a name that only starts like localhost', 'http://localhost.evil.example/'],
    ['credentials in the URL', 'http://user:pass@localhost/'],
    ['text that is not a URL', 'not a url'],
  ])('refuses %s', (_label, url) => {
    expect(() => checkUrl(url)).toThrow(UrlError);
  });

  it('allows more hosts only when the owner names them', () => {
    expect(() => checkUrl('https://staging.example.com/', ['localhost'])).toThrow(UrlError);
    expect(checkUrl('https://staging.example.com/', ['localhost', 'staging.example.com']).hostname).toBe('staging.example.com');
  });
});

describe('auditRoute in a real headless browser', () => {
  let pages: Pages;
  const channel = process.env['AUDIT_BROWSER_CHANNEL'] || undefined;
  beforeAll(async () => {
    pages = await servePages();
  });
  afterAll(async () => {
    await pages.close();
  });

  it('finds nothing on a good page', async () => {
    const audit = await auditRoute(`${pages.origin}/good`, { channel });
    expect(audit.violations).toEqual([]);
    expect(audit.title).toBe('Evidence');
    expect(audit.lang).toBe('en');
  });

  it('finds each planted problem on a bad page', async () => {
    const audit = await auditRoute(`${pages.origin}/bad`, { channel });
    expect([...new Set(audit.violations.map((v) => v.rule))].sort()).toEqual(BAD_RULES);
  });

  it('does not open a page that is not allowed, and never contacts it', async () => {
    await expect(auditRoute('http://example.invalid/', { channel })).rejects.toThrow(UrlError);
    expect(pages.hits).not.toContain('http://example.invalid/');
  });

  it('does not follow a redirect to another host', async () => {
    await expect(auditRoute(`${pages.origin}/redirect`, { channel, timeoutMs: 8000 })).rejects.toThrow();
  });

  it('blocks what the page itself loads from another host, and still audits the page', async () => {
    const audit = await auditRoute(`${pages.origin}/outside`, { channel });
    expect(audit.url).toBe(`${pages.origin}/outside`);
    expect(audit.violations).toEqual([]);
  });

  it('fails, with the browser error, on a page that is not there (the tool then answers isError)', async () => {
    await expect(auditRoute(`${pages.origin}/nope`, { channel })).rejects.toThrow(/HTTP 404|ERR_HTTP_RESPONSE_CODE_FAILURE/);
  });
});
