// packages/mcp-audit/tests/scanner.test.ts — scan_env_secrets and the path guard, on real folders.
import { symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PathError, resolveInside } from '../src/files.ts';
import { scanSecrets, scanText } from '../src/secrets.ts';
import { ASSIGNED, AWS_KEY, DB_URL, HEROKU, makeProject, removeProject } from './fixtures.ts';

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

