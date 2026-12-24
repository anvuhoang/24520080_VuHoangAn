// packages/mcp-audit/src/files.ts — the only way the tools touch the disk. Every path is kept inside the root,
// so a model (or a prompt injection) cannot read or write outside the project.
import { readdir, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

export class PathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PathError';
  }
}

const SKIPPED = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.vite', 'playwright-report', 'test-results']);
export const MAX_FILE_BYTES = 1024 * 1024;
export const MAX_FILES = 2000;

const isInside = (root: string, target: string) => {
  const rel = relative(root, target);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
};

// The real path (symlinks resolved) of `requested`, which must exist inside `root`.
export async function resolveInside(root: string, requested: string): Promise<string> {
  const realRoot = await realpath(resolve(root));
  const target = resolve(realRoot, requested);
  if (!isInside(realRoot, target)) throw new PathError(`"${requested}" is outside the project root.`);
  let real: string;
  try {
    real = await realpath(target);
  } catch {
    throw new PathError(`"${requested}" does not exist.`);
  }
  if (!isInside(realRoot, real)) throw new PathError(`"${requested}" is a link to a place outside the project root.`);
  return real;
}

// Files under `directory`, without dependencies, builds and git internals. Symbolic links are not followed.
export async function listFiles(directory: string): Promise<string[]> {
  const info = await stat(directory);
  if (info.isFile()) return [directory];
  const found: string[] = [];
  const walk = async (current: string): Promise<void> => {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      if (found.length >= MAX_FILES) return;
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED.has(entry.name)) await walk(path);
      } else if (entry.isFile()) {
        found.push(path);
      }
    }
  };
  await walk(directory);
  return found.sort();
}

export const toPosix = (root: string, file: string) => relative(root, file).split(sep).join('/');
