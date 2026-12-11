// Exercise/Ex_2/tests/tools.test.ts — the two scanners, the path guard and the patch tool, on real folders.
import { readFile, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { auditButtons, auditSource } from '../src/buttons.ts';
import { PathError, resolveInside } from '../src/files.ts';
import { applyPatch } from '../src/patch.ts';
import { scanSecrets, scanText } from '../src/secrets.ts';
import { ASSIGNED, AWS_KEY, BAD_COMPONENT, DB_URL, GOOD_COMPONENT, HEROKU, makeProject, removeProject } from './fixtures.ts';

const roots: string[] = [];
const project = async (files: Record<string, string>, options?: { git?: boolean }) => {
  const root = await makeProject(files, options);
  roots.push(root);
  return root;
};
afterEach(async () => {
  await Promise.all(roots.splice(0).map(removeProject));
});

const rules = (result: { findings: Array<{ rule: string }> }) => result.findings.map((f) => f.rule).sort();

describe('scanSecrets', () => {
  it('finds each planted secret with its file and line', async () => {
    const root = await project({ 'src/config.ts': `// settings\nconst k = '${AWS_KEY}';\nconst db = '${DB_URL}';\n${ASSIGNED}\nfetch('${HEROKU}');\n` });
    const result = await scanSecrets(root, 'src');
    expect(rules(result)).toEqual(['aws-access-key', 'connection-string', 'hardcoded-secret', 'heroku-url']);
    expect(result.findings.map((f) => f.line).sort()).toEqual([2, 3, 4, 5]);
    expect(result.findings.every((f) => f.file === 'src/config.ts')).toBe(true);
  });

  it('never returns the secret itself', async () => {
    const root = await project({ 'a.ts': `const k = '${AWS_KEY}';\n${ASSIGNED}\nconst db = '${DB_URL}';\n` });
    const text = JSON.stringify(await scanSecrets(root, '.'));
    expect(text).not.toContain(AWS_KEY);
    expect(text).not.toContain('hunter2pass');
    expect(text).not.toContain('Zx9Qm2Lp7Rt4Vb8N');
  });

  it('does not flag environment reads, placeholders or an empty .env.example', async () => {
    const root = await project({
      'src/ok.ts': "const secret = process.env.S3_SECRET_ACCESS_KEY;\nconst password = 'your_password_here';\nconst apiKey = import.meta.env.VITE_KEY;\n",
      '.env.example': 'S3_SECRET_ACCESS_KEY=\nMONGODB_URI=\n',
    });
    expect((await scanSecrets(root, '.')).findings).toEqual([]);
  });

  it('flags a .env that git would commit, and not one that is ignored', async () => {
    const leaky = await project({ '.env': 'A=1\n', '.env.production': 'B=2\n' });
    expect(rules(await scanSecrets(leaky, '.'))).toEqual(['env-not-ignored', 'env-not-ignored']);
    const safe = await project({ '.env': 'A=1\n', '.gitignore': '.env\n' });
    expect((await scanSecrets(safe, '.')).findings).toEqual([]);
  });

  it('says so when it cannot tell (no git repository)', async () => {
    const root = await project({ '.env': 'A=1\n' }, { git: false });
    const result = await scanSecrets(root, '.');
    expect(result.findings[0]?.message).toMatch(/not in a git repository/);
  });

  it('does not read a file over 1 MB (a bundle or a dump, not source)', async () => {
    const root = await project({ 'big.js': `const k = '${AWS_KEY}';\n${'x'.repeat(1024 * 1024)}` });
    expect(await scanSecrets(root, '.')).toEqual({ scannedFiles: 0, findings: [] });
  });

  it('skips node_modules and build output', async () => {
    const root = await project({ 'node_modules/p/index.js': ASSIGNED, 'dist/a.js': ASSIGNED, 'src/a.ts': 'export {};' });
    expect((await scanSecrets(root, '.')).scannedFiles).toBe(1);
  });

  it('does not mistake the autocomplete values of a password field for a password', () => {
    const line = "autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}";
    expect(scanText(line, 'a.tsx')).toEqual([]);
    expect(scanText(['password: "', 'Tr0ub4dor&3xx', '"'].join(''), 'a.ts')[0]?.rule).toBe('hardcoded-secret');
  });

  it('scanText reports a private key header', () => {
    expect(scanText(['-----BEGIN', 'PRIVATE KEY-----'].join(' '), 'k.pem')[0]?.rule).toBe('private-key');
  });
});

describe('auditSource (buttons)', () => {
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
    const found = auditSource('const a = <div role="button" onClick={f} onKeyDown={f}>x</div>;', 'a.tsx');
    expect(found.map((f) => f.rule)).toEqual(['clickable-non-button']);
  });

  it('does not count text that is hidden from assistive technology as a name', () => {
    const found = auditSource('const a = <button type="button"><span aria-hidden="true">x</span></button>;', 'a.tsx');
    expect(found.map((f) => f.rule)).toEqual(['unnamed-button']);
  });

  it('treats an empty aria-label as no name', () => {
    expect(auditSource('const a = <button type="button" aria-label=""></button>;', 'a.tsx')[0]?.rule).toBe('unnamed-button');
  });

  it('audits the components of a folder', async () => {
    const root = await project({ 'src/Bad.tsx': BAD_COMPONENT, 'src/Good.tsx': GOOD_COMPONENT, 'src/util.ts': 'export {};' });
    const result = await auditButtons(root, 'src');
    expect(result.scannedFiles).toBe(2);
    expect(new Set(result.findings.map((f) => f.file))).toEqual(new Set(['src/Bad.tsx']));
  });
});

describe('the path guard', () => {
  it('says "outside" for any outside path, without telling whether it exists', async () => {
    const root = await project({ 'a.ts': '' });
    await expect(resolveInside(root, '../no-such-folder-here')).rejects.toThrow(/outside the project root/);
  });

  it('refuses to leave the project root', async () => {
    const root = await project({ 'a.ts': '' });
    await expect(resolveInside(root, '..')).rejects.toThrow(PathError);
    await expect(resolveInside(root, '../..')).rejects.toThrow(/outside/);
    await expect(resolveInside(root, tmpdir())).rejects.toThrow(/outside/);
    await expect(resolveInside(root, 'nope')).rejects.toThrow(/does not exist/);
  });

  it('refuses a link that points outside (a junction on Windows)', async () => {
    const outside = await project({ 'secret.ts': ASSIGNED });
    const root = await project({ 'a.ts': '' });
    await symlink(outside, join(root, 'link'), 'junction');
    await expect(resolveInside(root, 'link')).rejects.toThrow(/outside/);
    expect((await scanSecrets(root, '.')).findings).toEqual([]); // the walk does not follow it either
  });
});

describe('applyPatch', () => {
  it('replaces exactly one occurrence', async () => {
    const root = await project({ 'a.tsx': '<div onClick={f}>Like</div>' });
    await applyPatch(root, { file: 'a.tsx', find: '<div onClick={f}>Like</div>', replace: '<button type="button" onClick={f}>Like</button>' });
    expect(await readFile(join(root, 'a.tsx'), 'utf8')).toBe('<button type="button" onClick={f}>Like</button>');
  });

  it('inserts "$&" literally (no replacement patterns)', async () => {
    const root = await project({ 'a.ts': 'old' });
    await applyPatch(root, { file: 'a.ts', find: 'old', replace: '$& $1' });
    expect(await readFile(join(root, 'a.ts'), 'utf8')).toBe('$& $1');
  });

  it.each([
    ['the text is missing', { file: 'a.ts', find: 'nothing', replace: 'x' }, /not in the file/],
    ['the text appears twice', { file: 'a.ts', find: 'x', replace: 'y' }, /more than once/],
    ['the file is outside the root', { file: '../a.ts', find: 'x', replace: 'y' }, /outside|does not exist/],
    ['the file is not source code', { file: '.env', find: 'A', replace: 'B' }, /Only/],
    ['the text to find is empty', { file: 'a.ts', find: '', replace: 'y' }, /empty/],
  ])('refuses when %s, and changes nothing', async (_label, patch, message) => {
    const root = await project({ 'a.ts': 'x x', '.env': 'A=1' });
    await writeFile(join(root, 'a.ts'), 'x x');
    await expect(applyPatch(root, patch)).rejects.toThrow(message);
    expect(await readFile(join(root, 'a.ts'), 'utf8')).toBe('x x');
    expect(await readFile(join(root, '.env'), 'utf8')).toBe('A=1');
  });
});
