// packages/mcp-audit/src/patch.ts — propose_a11y_patch: the one tool that WRITES. It reads one source file inside the project, works
// out the repairs that jsx.ts knows are safe, writes the file and returns the unified diff of exactly what changed.
// The agent never runs it without a person's approval (toolApproval); the server still limits what it can do:
//   one file, inside the root, .tsx or .jsx, no larger than 1 MB; only repairs it generates itself (the model sends no text);
//   a file that would not parse after the repair is left untouched; the write is atomic.
import { readFile, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { createTwoFilesPatch } from 'diff';
import { MAX_FILE_BYTES, resolveInside, toPosix } from './files.ts';
import { applyEdits, auditSource, planFixes, syntaxErrors, type Fixed, type Skipped } from './jsx.ts';

export interface PatchResult {
  file: string;
  changed: boolean;
  fixed: Fixed[];
  skipped: Skipped[];
  diff: string;
}

export class PatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PatchError';
  }
}

async function load(root: string, file: string) {
  const realRoot = await realpath(root);
  const target = await resolveInside(realRoot, file);
  const info = await stat(target);
  if (!info.isFile() || !/\.[jt]sx$/i.test(basename(target))) throw new PatchError('Only .tsx and .jsx files can be repaired.');
  if (info.size > MAX_FILE_BYTES) throw new PatchError('The file is too large.');
  return { target, name: toPosix(realRoot, target), source: await readFile(target, 'utf8') };
}

// What the repair would do, without writing anything. The agent shows this to the person who is asked to approve.
export async function previewA11yPatch(root: string, file: string): Promise<PatchResult> {
  const { name, source } = await load(root, file);
  return plan(name, source).result;
}

export async function proposeA11yPatch(root: string, file: string): Promise<PatchResult> {
  const { target, name, source } = await load(root, file);
  const { result, next } = plan(name, source);
  if (!result.changed) return result;
  // temp file in the same folder, then rename: a crash cannot leave half a file
  const temporary = join(dirname(target), `.${basename(target)}.${process.pid}.tmp`);
  await writeFile(temporary, next, 'utf8');
  await rename(temporary, target);
  return result;
}

function plan(name: string, source: string): { result: PatchResult; next: string } {
  const { edits, fixed, skipped } = planFixes(source, name);
  if (edits.length === 0) return { result: { file: name, changed: false, fixed, skipped, diff: '' }, next: source };
  const next = applyEdits(source, edits);
  if (syntaxErrors(next, name) > 0) throw new PatchError('The repair would leave a syntax error, so nothing was written.');
  // the repaired spots must be clean now: a repair that does not fix what it claims is not made
  const before = auditSource(source, name).filter((f) => f.rule === 'clickable-non-button' || f.rule === 'link-without-href').length;
  const after = auditSource(next, name).filter((f) => f.rule === 'clickable-non-button' || f.rule === 'link-without-href').length;
  if (after !== before - fixed.length) throw new PatchError('The repair did not remove the problems it was meant to, so nothing was written.');
  const diff = createTwoFilesPatch(`a/${name}`, `b/${name}`, source, next, undefined, undefined, { context: 2 });
  return { result: { file: name, changed: true, fixed, skipped, diff }, next };
}
