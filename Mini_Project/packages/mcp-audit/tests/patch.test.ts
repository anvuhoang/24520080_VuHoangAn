// packages/mcp-audit/tests/patch.test.ts — propose_a11y_patch on real folders: what it writes, what it refuses, and that a preview writes nothing.
import { readdir, readFile, stat, truncate, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PathError } from '../src/files.ts';
import { PatchError, previewA11yPatch, proposeA11yPatch } from '../src/patch.ts';
import { BAD_COMPONENT, GOOD_COMPONENT, makeProject, removeProject } from './fixtures.ts';

const roots: string[] = [];
const project = async (files: Record<string, string>) => {
  const root = await makeProject(files);
  roots.push(root);
  return root;
};
afterEach(async () => {
  await Promise.all(roots.splice(0).map(removeProject));
});
const read = (root: string, file: string) => readFile(join(root, file), 'utf8');

describe('proposeA11yPatch', () => {
  it('writes the repair, returns the unified diff of exactly that change, and lists what it left', async () => {
    const root = await project({ 'src/Bad.tsx': BAD_COMPONENT });
    const result = await proposeA11yPatch(root, 'src/Bad.tsx');
    expect(result.changed).toBe(true);
    expect(result.fixed.map((f) => [f.rule, f.line])).toEqual([['clickable-non-button', 4]]);
    expect(result.skipped.map((s) => s.rule)).toEqual(['unnamed-button', 'img-without-alt']);
    expect(await read(root, 'src/Bad.tsx')).toContain('<button type="button" className="post__option" onClick={() => {}}>Like</button>');
    expect(result.diff).toContain('--- a/src/Bad.tsx');
    expect(result.diff).toContain('+++ b/src/Bad.tsx');
    expect(result.diff).toMatch(/^-.*<div className="post__option"/m);
    expect(result.diff).toMatch(/^\+.*<button type="button" className="post__option"/m);
  });

  it('leaves the lines it did not repair as they were (the unnamed button and the image)', async () => {
    const root = await project({ 'src/Bad.tsx': BAD_COMPONENT });
    await proposeA11yPatch(root, 'src/Bad.tsx');
    const after = await read(root, 'src/Bad.tsx');
    expect(after).toContain('<button type="button"><svg aria-hidden="true" /></button>');
    expect(after).toContain('<img src="a.png" />');
  });

  it('is idempotent: a second run has nothing to repair', async () => {
    const root = await project({ 'src/Bad.tsx': BAD_COMPONENT });
    await proposeA11yPatch(root, 'src/Bad.tsx');
    const again = await proposeA11yPatch(root, 'src/Bad.tsx');
    expect(again).toMatchObject({ changed: false, fixed: [], diff: '' });
    expect(again.skipped).toHaveLength(2);
  });

  it('writes nothing for a file that is already good', async () => {
    const root = await project({ 'src/Good.tsx': GOOD_COMPONENT });
    const before = (await stat(join(root, 'src/Good.tsx'))).mtimeMs;
    expect(await proposeA11yPatch(root, 'src/Good.tsx')).toMatchObject({ changed: false, skipped: [] });
    expect((await stat(join(root, 'src/Good.tsx'))).mtimeMs).toBe(before);
  });

  it('leaves no temporary file behind', async () => {
    const root = await project({ 'src/Bad.tsx': BAD_COMPONENT });
    await proposeA11yPatch(root, 'src/Bad.tsx');
    expect(await readdir(join(root, 'src'))).toEqual(['Bad.tsx']);
  });

  it('refuses to write a file that would not parse after the repair, and leaves it as it was', async () => {
    const broken = 'const a = <div onClick={f}>Like</div>;\nconst b = (;\n';
    const root = await project({ 'src/Broken.tsx': broken });
    await expect(proposeA11yPatch(root, 'src/Broken.tsx')).rejects.toThrow(PatchError);
    expect(await read(root, 'src/Broken.tsx')).toBe(broken);
  });

  it.each([
    ['a file outside the root', '../outside.tsx', PathError],
    ['a file that is not there', 'src/none.tsx', PathError],
    ['a file that is not JSX', 'src/util.ts', PatchError],
    ['a .env file', '.env', PatchError],
    ['a folder', 'src', PatchError],
  ])('refuses %s', async (_label, file, error) => {
    const root = await project({ 'src/util.ts': 'export {};', '.env': 'A=1\n' });
    await expect(proposeA11yPatch(root, file)).rejects.toThrow(error);
    expect(await read(root, '.env')).toBe('A=1\n');
  });

  it('refuses a file over 1 MB', async () => {
    const root = await project({ 'src/Big.tsx': 'x' });
    await truncate(join(root, 'src/Big.tsx'), 1024 * 1024 + 1);
    await expect(proposeA11yPatch(root, 'src/Big.tsx')).rejects.toThrow(/too large/);
  });
});

describe('previewA11yPatch', () => {
  it('shows the same diff as the write, and writes nothing', async () => {
    const root = await project({ 'src/Bad.tsx': BAD_COMPONENT });
    const preview = await previewA11yPatch(root, 'src/Bad.tsx');
    expect(await read(root, 'src/Bad.tsx')).toBe(BAD_COMPONENT);
    const written = await proposeA11yPatch(root, 'src/Bad.tsx');
    expect(written.diff).toBe(preview.diff);
    expect(preview.changed).toBe(true);
  });

  it('is not changed by the file being edited by hand in between: the diff is made from the file as it is now', async () => {
    const root = await project({ 'src/Bad.tsx': BAD_COMPONENT });
    await writeFile(join(root, 'src/Bad.tsx'), BAD_COMPONENT.replace('Like', 'Like it'));
    expect((await previewA11yPatch(root, 'src/Bad.tsx')).diff).toContain('Like it');
  });
});
