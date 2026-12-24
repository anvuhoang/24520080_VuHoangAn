// packages/mcp-audit/src/jsx.ts — reads TSX/JSX as a syntax tree (never with a regex) and does two things with it:
//   auditSource  reports what is clickable but not a button or link, buttons without a name, and images without alt;
//   planFixes    works out the repairs that are safe to make by machine, and says why each of the others is left to a person.
// A repair is made only when it cannot change what the page means. Naming a button or describing a picture needs a human.
import ts from 'typescript';
import type { Finding } from './secrets.ts';

// Elements the browser gives no keyboard behaviour or role to
const NOT_INTERACTIVE = new Set(['div', 'span', 'li', 'p', 'img', 'svg', 'section', 'article', 'header', 'footer', 'main', 'nav', 'ul', 'ol', 'td', 'tr', 'i', 'b', 'em', 'strong', 'small', 'label', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const CLICK = new Set(['onClick', 'onMouseDown', 'onMouseUp', 'onPointerDown', 'onPointerUp', 'onDoubleClick']);
const KEYS = new Set(['onKeyDown', 'onKeyUp', 'onKeyPress']);
const NAMING = ['aria-label', 'aria-labelledby', 'title'];
// What a <button> may not contain: it would be invalid HTML, and browsers repair it differently
const BLOCK = new Set(['div', 'p', 'section', 'article', 'header', 'footer', 'main', 'nav', 'ul', 'ol', 'li', 'table', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'button', 'a', 'input', 'select', 'textarea']);
// Tags that can become a button without changing the layout rules of the page around them
const CONVERTIBLE = new Set(['div', 'span', 'a']);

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

const parse = (source: string, file: string) => ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, /\.tsx$/i.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.JSX);
const lineOf = (tree: ts.SourceFile, node: ts.Node) => tree.getLineAndCharacterOfPosition(node.getStart()).line + 1;

// A button with the full keyboard support of a button is accepted as it is
const isFullButton = (element: Opening) => stringValue(element, 'role') === 'button' && has(element, 'tabIndex') && [...KEYS].some((name) => has(element, name));

function problemsOf(element: Opening, children: ts.NodeArray<ts.JsxChild> | null): Array<{ rule: string; message: string }> {
  const found: Array<{ rule: string; message: string }> = [];
  const tag = element.tagName.getText();
  const clickable = attributes(element).some((a) => CLICK.has(nameOf(a)));
  if (clickable && NOT_INTERACTIVE.has(tag) && !isFullButton(element)) {
    found.push({ rule: 'clickable-non-button', message: `<${tag}> has a click handler but is not a <button>: no keyboard access and no button role.` });
  }
  if (tag === 'a' && clickable && !has(element, 'href') && !hasSpread(element)) {
    found.push({ rule: 'link-without-href', message: '<a> with a click handler and no href is not focusable. Use a <button>.' });
  }
  if (tag === 'button') {
    const named = NAMING.some((name) => stringValue(element, name)?.trim()) || hasSpread(element) || (children !== null && hasNamingContent(children));
    if (!named) found.push({ rule: 'unnamed-button', message: '<button> without an accessible name (no text, aria-label or aria-labelledby).' });
  }
  if (tag === 'img' && !has(element, 'alt') && !hasSpread(element)) {
    found.push({ rule: 'img-without-alt', message: '<img> without an alt attribute.' });
  }
  return found;
}

export function auditSource(source: string, file: string): Finding[] {
  const tree = parse(source, file);
  const findings: Finding[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      for (const problem of problemsOf(opening, ts.isJsxElement(node) ? node.children : null)) findings.push({ file, line: lineOf(tree, node), ...problem });
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return findings;
}

// ---- repairs

export interface Edit {
  start: number;
  end: number;
  text: string;
}

export interface Fixed {
  line: number;
  rule: string;
  description: string;
}

export interface Skipped {
  line: number;
  rule: string;
  reason: string;
}

export interface FixPlan {
  edits: Edit[];
  fixed: Fixed[];
  skipped: Skipped[];
}

const SKIP_NEEDS_PERSON: Record<string, string> = {
  'unnamed-button': 'A person must write the name: a made-up label would be read out to people using a screen reader.',
  'img-without-alt': 'A person must describe the picture (or decide that it is decoration): alt="" would hide evidence from a screen reader.',
};

export function planFixes(source: string, file: string): FixPlan {
  const tree = parse(source, file);
  const plan: FixPlan = { edits: [], fixed: [], skipped: [] };

  const visit = (node: ts.Node, insideInteractive: boolean): void => {
    let nextInside = insideInteractive;
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      const children = ts.isJsxElement(node) ? node.children : null;
      const tag = opening.tagName.getText();
      const line = lineOf(tree, node);
      const problems = problemsOf(opening, children);

      for (const problem of problems) {
        if (problem.rule === 'clickable-non-button' || problem.rule === 'link-without-href') {
          const reason = whyNotConvertible(node, opening, children, tag, insideInteractive);
          if (reason || !ts.isJsxElement(node)) plan.skipped.push({ line, rule: problem.rule, reason: reason ?? 'The element has no content.' });
          else {
            plan.edits.push(...convertToButton(node));
            plan.fixed.push({ line, rule: problem.rule, description: `<${tag}> became <button type="button">.` });
          }
        } else {
          plan.skipped.push({ line, rule: problem.rule, reason: SKIP_NEEDS_PERSON[problem.rule] ?? 'A person must decide.' });
        }
      }
      if (tag === 'button' || (tag === 'a' && has(opening, 'href'))) nextInside = true;
    }
    ts.forEachChild(node, (child) => visit(child, nextInside));
  };
  visit(tree, false);
  plan.edits.sort((a, b) => a.start - b.start);
  return plan;
}

function whyNotConvertible(node: ts.Node, opening: Opening, children: ts.NodeArray<ts.JsxChild> | null, tag: string, insideInteractive: boolean): string | null {
  if (!CONVERTIBLE.has(tag)) return `<${tag}> is structure (a list item, a paragraph, ...): turning it into a button would break the markup around it.`;
  if (!ts.isJsxElement(node) || children === null) return 'The element has no content, so the button would have no name.';
  if (hasSpread(opening)) return 'The element spreads props: they may hold the key handlers or a role, so a person must look.';
  if ([...KEYS].some((name) => has(opening, name))) return 'The element has its own key handlers: merging them with the click of a native button is a decision for a person.';
  if (insideInteractive) return 'It is inside a button or a link: a button inside one is invalid.';
  if (!hasNamingContent(children)) return 'The element has no text or label, so the button would have no name.';
  const hasBlock = (list: ts.NodeArray<ts.JsxChild>): boolean =>
    list.some((child) => {
      if (ts.isJsxFragment(child)) return hasBlock(child.children);
      if (!ts.isJsxElement(child) && !ts.isJsxSelfClosingElement(child)) return false;
      const inner = ts.isJsxElement(child) ? child.openingElement : child;
      return BLOCK.has(inner.tagName.getText()) || (ts.isJsxElement(child) && hasBlock(child.children));
    });
  if (hasBlock(children)) return 'It contains block elements or other controls, which a button may not contain.';
  return null;
}

// <div className="x" role="button" tabIndex={0} onClick={f}>Like</div>
//   -> <button type="button" className="x" onClick={f}>Like</button>
function convertToButton(node: ts.JsxElement): Edit[] {
  const opening = node.openingElement;
  const edits: Edit[] = [];
  const tagName = opening.tagName;
  edits.push({ start: tagName.getStart(), end: tagName.getEnd(), text: 'button' });
  if (!has(opening, 'type')) edits.push({ start: tagName.getEnd(), end: tagName.getEnd(), text: ' type="button"' });
  // a role and a tab stop are what a native button has already
  for (const attribute of attributes(opening)) {
    const name = nameOf(attribute);
    if (name === 'role' && stringValue(opening, 'role') === 'button') edits.push({ start: attribute.getFullStart(), end: attribute.getEnd(), text: '' });
    if (name === 'tabIndex' && ['0', '{0}'].includes(stringValue(opening, 'tabIndex') ?? '')) edits.push({ start: attribute.getFullStart(), end: attribute.getEnd(), text: '' });
  }
  const closing = node.closingElement.tagName;
  edits.push({ start: closing.getStart(), end: closing.getEnd(), text: 'button' });
  return edits;
}

export function applyEdits(source: string, edits: readonly Edit[]): string {
  let result = source;
  for (const edit of [...edits].sort((a, b) => b.start - a.start || b.end - a.end)) result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  return result;
}

// Does the text still parse as TSX/JSX? A repair that leaves a syntax error is never written.
export function syntaxErrors(source: string, file: string): number {
  const result = ts.transpileModule(source, { fileName: file, reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.Latest } });
  return result.diagnostics?.length ?? 0;
}
