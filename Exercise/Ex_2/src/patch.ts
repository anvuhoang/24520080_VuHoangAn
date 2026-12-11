// Exercise/Ex_2/src/patch.ts — the one tool that WRITES. It replaces one exact piece of text in one source file
// inside the project. It refuses anything ambiguous, so an approval is an approval of exactly this change.
import { readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { MAX_FILE_BYTES, resolveInside, toPosix } from './files.ts';

export interface Patch {
  file: string;
  find: string;
  replace: string;
}

const EDITABLE = /\.(?:tsx|ts|jsx|js|css)$/i;

export async function applyPatch(root: string, { file, find, replace }: Patch): Promise<string> {
  const realRoot = await realpath(root);
  const target = await resolveInside(realRoot, file);
  const info = await stat(target);
  if (!info.isFile() || !EDITABLE.test(basename(target))) throw new Error('Only .ts, .tsx, .js, .jsx and .css files can be patched.');
  if (info.size > MAX_FILE_BYTES) throw new Error('The file is too large to patch.');
  if (find === '') throw new Error('The text to replace must not be empty.');
  const source = await readFile(target, 'utf8');
  const first = source.indexOf(find);
  if (first === -1) throw new Error('The text to replace is not in the file.');
  if (source.indexOf(find, first + 1) !== -1) throw new Error('The text to replace appears more than once; give more context.');
  await writeFile(target, source.slice(0, first) + replace + source.slice(first + find.length), 'utf8');
  return `Patched ${toPosix(realRoot, target)}.`;
}
