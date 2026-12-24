// packages/mcp-audit/tests/jsx.test.ts — reading TSX as a syntax tree: what is reported, and which repairs are made by machine.
import { describe, expect, it } from 'vitest';
import { applyEdits, auditSource, planFixes, syntaxErrors } from '../src/jsx.ts';
import { BAD_COMPONENT, GOOD_COMPONENT } from './fixtures.ts';

const fix = (source: string) => {
  const plan = planFixes(source, 'a.tsx');
  return { ...plan, text: applyEdits(source, plan.edits) };
};

describe('auditSource', () => {
  it('finds a clickable div, an unnamed button and an img without alt, with line numbers', () => {
    expect(auditSource(BAD_COMPONENT, 'Bad.tsx').map((f) => [f.rule, f.line])).toEqual([
      ['clickable-non-button', 4],
      ['unnamed-button', 5],
      ['img-without-alt', 6],
    ]);
  });

  it('is silent on named buttons, a full keyboard widget, links and decorative images', () => {
    expect(auditSource(GOOD_COMPONENT, 'Good.tsx')).toEqual([]);
  });

  it('is not fooled by the word onClick in a comment or a string', () => {
    expect(auditSource("// <div onClick={x}>\nconst s = '<div onClick={x}>';\n", 'a.tsx')).toEqual([]);
  });

  it('flags role="button" without a keyboard handler, and <a> without href', () => {
    expect(auditSource('const a = <div role="button" tabIndex={0} onClick={f}>x</div>;', 'a.tsx')[0]?.rule).toBe('clickable-non-button');
    expect(auditSource('const a = <a onClick={f}>x</a>;', 'a.tsx')[0]?.rule).toBe('link-without-href');
  });

  it('wants a tabIndex too: a div with role and key handler still cannot be reached with Tab', () => {
    expect(auditSource('const a = <div role="button" onClick={f} onKeyDown={f}>x</div>;', 'a.tsx').map((f) => f.rule)).toEqual(['clickable-non-button']);
  });

  it('does not count text that is hidden from assistive technology as a name', () => {
    expect(auditSource('const a = <button type="button"><span aria-hidden="true">x</span></button>;', 'a.tsx').map((f) => f.rule)).toEqual(['unnamed-button']);
  });

  it('treats an empty aria-label as no name', () => {
    expect(auditSource('const a = <button type="button" aria-label=""></button>;', 'a.tsx')[0]?.rule).toBe('unnamed-button');
  });
});

describe('planFixes: what a machine may repair', () => {
  it('turns a clickable div into a button and keeps its handler and class', () => {
    const { text, fixed } = fix('const a = <div className="like" onClick={f}>Like</div>;');
    expect(text).toBe('const a = <button type="button" className="like" onClick={f}>Like</button>;');
    expect(fixed).toEqual([{ line: 1, rule: 'clickable-non-button', description: '<div> became <button type="button">.' }]);
  });

  it('drops the role and tab stop that the native button already has', () => {
    const { text } = fix('const a = <div role="button" tabIndex={0} onClick={f}>Like</div>;');
    expect(text).toBe('const a = <button type="button" onClick={f}>Like</button>;');
  });

  it('turns an <a onClick> with no href into a button, and a <span> too', () => {
    expect(fix('const a = <a onClick={f}>Open</a>;').text).toBe('const a = <button type="button" onClick={f}>Open</button>;');
    expect(fix('const a = <span onClick={f}>Open</span>;').text).toBe('const a = <button type="button" onClick={f}>Open</button>;');
  });

  it('keeps a type that is already there and repairs two elements in one file', () => {
    const { text, fixed } = fix('const a = <><div type="submit" onClick={f}>A</div><div onClick={g}>B</div></>;');
    expect(text).toBe('const a = <><button type="submit" onClick={f}>A</button><button type="button" onClick={g}>B</button></>;');
    expect(fixed).toHaveLength(2);
  });

  it('repairs an element that holds inline children (text, an icon with a label, a component)', () => {
    expect(fix('const a = <div onClick={f}><b>Bold</b> text</div>;').text).toContain('<button type="button" onClick={f}><b>Bold</b> text</button>');
    expect(fix('const a = <div onClick={f}><Icon />Like</div>;').fixed).toHaveLength(1);
  });

  it.each([
    ['has its own key handlers', 'const a = <div onClick={f} onKeyDown={g}>Like</div>;', /key handlers/],
    ['spreads props', 'const a = <div {...props} onClick={f}>Like</div>;', /spreads props/],
    ['has no content', 'const a = <div onClick={f} />;', /no content/],
    ['has no text to name it', 'const a = <div onClick={f}><svg aria-hidden="true" /></div>;', /no name|no text/],
    ['holds a block element', 'const a = <div onClick={f}><div>Like</div></div>;', /block elements/],
    ['holds another control', 'const a = <div onClick={f}><button type="button">x</button>Like</div>;', /block elements|controls/],
    ['is a list item', 'const a = <li onClick={f}>Like</li>;', /structure/],
    ['is a paragraph', 'const a = <p onClick={f}>Like</p>;', /structure/],
    ['sits inside a button', 'const a = <button type="button">x<span onClick={f}>Like</span></button>;', /inside a button/],
    ['sits inside a link', 'const a = <a href="/x"><span onClick={f}>Like</span></a>;', /inside a button or a link/],
  ])('leaves an element alone that %s, and says why', (_label, source, reason) => {
    const { text, skipped, edits } = fix(source);
    expect(edits).toEqual([]);
    expect(text).toBe(source);
    expect(skipped[0]?.reason).toMatch(reason);
  });

  it('never invents a name or a description: those are skipped for a person', () => {
    const { text, skipped, edits } = fix('const a = <section><button type="button"><svg aria-hidden="true" /></button><img src="a.png" /></section>;');
    expect(edits).toEqual([]);
    expect(text).toContain('<img src="a.png" />');
    expect(skipped.map((s) => s.rule)).toEqual(['unnamed-button', 'img-without-alt']);
    expect(skipped[0]?.reason).toMatch(/person must write the name/);
    expect(skipped[1]?.reason).toMatch(/person must describe/);
  });

  it('leaves good code as it is', () => {
    const { edits, fixed, skipped } = fix(GOOD_COMPONENT);
    expect([edits, fixed, skipped]).toEqual([[], [], []]);
  });

  it('produces code that parses and that the audit no longer flags', () => {
    const source = 'export const A = () => (\n  <section>\n    <div className="a" role="button" tabIndex={0} onClick={f}>One</div>\n    <a onClick={g}>Two</a>\n  </section>\n);\n';
    const { text } = fix(source);
    expect(syntaxErrors(text, 'a.tsx')).toBe(0);
    expect(auditSource(text, 'a.tsx')).toEqual([]);
  });
});

describe('syntaxErrors and applyEdits', () => {
  it('counts a broken file', () => {
    expect(syntaxErrors('const a = <div>;', 'a.tsx')).toBeGreaterThan(0);
    expect(syntaxErrors('const a = <div />;', 'a.tsx')).toBe(0);
  });

  it('applies edits from the end, so earlier positions stay right', () => {
    expect(applyEdits('abcdef', [{ start: 1, end: 2, text: 'XX' }, { start: 4, end: 5, text: '' }])).toBe('aXXcdf');
  });
});
