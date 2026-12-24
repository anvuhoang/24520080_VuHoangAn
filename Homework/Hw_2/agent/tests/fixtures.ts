// Homework/Hw_2/agent/tests/fixtures.ts — a throwaway project with planted defects, created for each test run.
// The "secrets" are built from pieces, so this file itself does not contain anything a scanner would flag.
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const AWS_KEY = ['AKIA', 'IOSFODNN7', 'ABCDEFG'].join('');
export const DB_URL = ['mongodb+srv://admin:', 'hunter2pass', '@cluster0.mongodb.net/db'].join('');
export const HEROKU = ['https://old-api.', 'herokuapp', '.com/posts'].join('');
export const ASSIGNED = ['const apiKey = "', 'Zx9Qm2Lp7Rt4Vb8N', '";'].join('');

export const BAD_COMPONENT = `export function Bad() {
  return (
    <section>
      <div className="post__option" onClick={() => {}}>Like</div>
      <button type="button"><svg aria-hidden="true" /></button>
      <img src="a.png" />
    </section>
  );
}
`;

export const GOOD_COMPONENT = `export function Good({ name }: { name: string }) {
  return (
    <section>
      <button type="button" aria-label={\`Like \${name}\`}><svg aria-hidden="true" /></button>
      <button type="button">{name}</button>
      <button type="button"><img src="x.png" alt="Share" /></button>
      <div role="button" tabIndex={0} onClick={() => {}} onKeyDown={() => {}}>full keyboard support</div>
      <a href="/x" onClick={() => {}}>link</a>
      <img src="decoration.png" alt="" />
    </section>
  );
}
`;

export async function makeProject(files: Record<string, string>, { git = true } = {}): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'audit-'));
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, name)), { recursive: true });
    await writeFile(join(root, name), content, 'utf8');
  }
  if (git) execFileSync('git', ['init', '--quiet'], { cwd: root });
  return root;
}

export const removeProject = (root: string) => rm(root, { recursive: true, force: true });
