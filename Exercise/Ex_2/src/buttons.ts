// Exercise/Ex_2/src/buttons.ts — audit_wcag_buttons: reads TSX/JSX as a syntax tree (not with a regex) and
// reports things that are clickable but are not buttons or links, and buttons without a name.
import { readFile, realpath } from 'node:fs/promises';
import ts from 'typescript';
import { listFiles, resolveInside, toPosix } from './files.ts';
import type { Finding, ScanResult } from './secrets.ts';

// Elements the browser gives no keyboard behaviour or role to
const NOT_INTERACTIVE = new Set(['div', 'span', 'li', 'p', 'img', 'svg', 'section', 'article', 'header', 'footer', 'main', 'nav', 'ul', 'ol', 'td', 'tr', 'i', 'b', 'em', 'strong', 'small', 'label', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const CLICK = new Set(['onClick', 'onMouseDown', 'onMouseUp', 'onPointerDown', 'onPointerUp', 'onDoubleClick']);
const NAMING = ['aria-label', 'aria-labelledby', 'title'];

type Opening = ts.JsxOpeningElement | ts.JsxSelfClosingElement;

const attributes = (element: Opening) => element.attributes.properties.filter(ts.isJsxAttribute);
const nameOf = (attribute: ts.JsxAttribute) => attribute.name.getText();
const has = (element: Opening, name: string) => attributes(element).some((a) => nameOf(a) === name);
const hasSpread = (element: Opening) => element.attributes.properties.some(ts.isJsxSpreadAttribute);

const stringValue = (element: Opening, name: string): string | undefined => {
  const initializer = attributes(element).find((a) => nameOf(a) === name)?.initializer;
  if (!initializer) return undefined;
  if (ts.isStringLiteral(initializer)) return initializer.text;
  return initializer.getText(); // an expression: assume it produces something
};

// Can the children give an accessible name? Text, an expression, or an element that carries one.
function hasNamingContent(children: ts.NodeArray<ts.JsxChild>): boolean {
  return children.some((child) => {
    if (ts.isJsxText(child)) return child.text.trim() !== '';
    if (ts.isJsxExpression(child)) return child.expression !== undefined;
    if (ts.isJsxFragment(child)) return hasNamingContent(child.children);
    const opening = ts.isJsxElement(child) ? child.openingElement : child;
    if (stringValue(opening, 'aria-hidden') === 'true') return false;
    const tag = opening.tagName.getText();
    if (tag === 'img') return Boolean(stringValue(opening, 'alt')?.trim());
    if (NAMING.some((name) => has(opening, name))) return true;
    if (tag[0] === tag[0]?.toUpperCase()) return true; // a component: it may render text
    return ts.isJsxElement(child) && hasNamingContent(child.children);
  });
}

export function auditSource(source: string, file: string): Finding[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, /\.tsx$/i.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.JSX);
  const findings: Finding[] = [];
  const report = (node: ts.Node, rule: string, message: string) =>
    findings.push({ file, line: tree.getLineAndCharacterOfPosition(node.getStart()).line + 1, rule, message });

  const check = (element: Opening, children: ts.NodeArray<ts.JsxChild> | null) => {
    const tag = element.tagName.getText();
    const clickable = attributes(element).some((a) => CLICK.has(nameOf(a)));

    if (clickable && NOT_INTERACTIVE.has(tag)) {
      const full = stringValue(element, 'role') === 'button' && has(element, 'tabIndex') && (has(element, 'onKeyDown') || has(element, 'onKeyUp'));
      if (!full) report(element, 'clickable-non-button', `<${tag}> has a click handler but is not a <button>: no keyboard access and no button role.`);
    }
    if (tag === 'a' && clickable && !has(element, 'href') && !hasSpread(element)) {
      report(element, 'link-without-href', '<a> with a click handler and no href is not focusable. Use a <button>.');
    }
    if (tag === 'button') {
      const named = NAMING.some((name) => stringValue(element, name)?.trim()) || hasSpread(element) || (children !== null && hasNamingContent(children));
      if (!named) report(element, 'unnamed-button', '<button> without an accessible name (no text, aria-label or aria-labelledby).');
    }
    if (tag === 'img' && !has(element, 'alt') && !hasSpread(element)) {
      report(element, 'img-without-alt', '<img> without an alt attribute.');
    }
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxElement(node)) check(node.openingElement, node.children);
    else if (ts.isJsxSelfClosingElement(node)) check(node, null);
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return findings;
}

export async function auditButtons(root: string, directory: string): Promise<ScanResult> {
  const realRoot = await realpath(root);
  const target = await resolveInside(realRoot, directory);
  const files = (await listFiles(target)).filter((file) => /\.[jt]sx$/i.test(file));
  const findings: Finding[] = [];
  for (const file of files) findings.push(...auditSource(await readFile(file, 'utf8'), toPosix(realRoot, file)));
  return { scannedFiles: files.length, findings };
}
