// packages/mcp-audit/src/secrets.ts — scan_env_secrets: secrets written into source files, .env files that git would
// commit, and dead Heroku URLs. A matched value is NEVER returned: the result goes to a language model.
import { execFile } from 'node:child_process';
import { readFile, realpath, stat } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { promisify } from 'node:util';
import { MAX_FILE_BYTES, listFiles, resolveInside, toPosix } from './files.ts';

const run = promisify(execFile);

export interface Finding {
  file: string;
  line: number;
  rule: string;
  message: string;
}

export interface ScanResult {
  scannedFiles: number;
  findings: Finding[];
}

interface Rule {
  id: string;
  message: string;
  pattern: RegExp;
}

export const RULES: readonly Rule[] = [
  { id: 'private-key', message: 'A private key block.', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  { id: 'aws-access-key', message: 'An AWS access key id.', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { id: 'github-token', message: 'A GitHub token.', pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { id: 'live-api-key', message: 'A live secret API key.', pattern: /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}\b|\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { id: 'google-api-key', message: 'A Google API key (a Firebase web key is public, anything else is not).', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { id: 'connection-string', message: 'A connection string with a password in it.', pattern: /\b(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis):\/\/[^\s:/'"@]+:[^\s/'"@]+@/ },
  {
    id: 'hardcoded-secret',
    message: 'A secret, password or token written as a string.',
    pattern: /(?:secret|password|passwd|api[_-]?key|access[_-]?key|private[_-]?key|auth[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["'`](?<value>[^"'`\s${}<>]{8,})["'`]/i,
  },
  { id: 'heroku-url', message: 'A Heroku app URL (the free dynos are gone).', pattern: /\b[a-z0-9-]+\.herokuapp\.com\b/i },
];

const TEXT_FILE = /\.(?:[cm]?[jt]sx?|json|ya?ml|toml|ini|conf|properties|env|sh|md|html|css|txt)$|(?:^|[\\/])\.env(?:\.[\w.-]+)?$/i;
const ENV_FILE = /^\.env(?:\.(?!example$|sample$|template$)[\w-]+)*$/i;

// Values of the HTML autocomplete attribute: `cond ? 'current-password' : 'new-password'` is not a password
const AUTOCOMPLETE = new Set(['current-password', 'new-password', 'one-time-code']);

// Lines that name a variable or hold an obvious placeholder are not leaks
const PLACEHOLDER = /process\.env|import\.meta\.env|\bexample\b|changeme|your[_-]|<[^>]+>|\*{4,}|x{6,}|dummy|fake|test[_-]?(?:key|secret|password|token)/i;

export function scanText(text: string, file: string): Finding[] {
  const findings: Finding[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    for (const rule of RULES) {
      const match = rule.pattern.exec(line);
      if (!match) continue;
      if (rule.id === 'hardcoded-secret' && (PLACEHOLDER.test(line) || AUTOCOMPLETE.has(match.groups?.['value'] ?? ''))) continue;
      findings.push({ file, line: index + 1, rule: rule.id, message: rule.message });
    }
  });
  return findings;
}

// true: git ignores it; false: git would commit it (or already does); null: not in a git repository
export async function isIgnoredByGit(file: string): Promise<boolean | null> {
  try {
    await run('git', ['check-ignore', '--quiet', '--', basename(file)], { cwd: dirname(file) });
    return true;
  } catch (error) {
    return (error as { code?: unknown }).code === 1 ? false : null;
  }
}

export async function scanSecrets(root: string, directory: string): Promise<ScanResult> {
  const realRoot = await realpath(root);
  const target = await resolveInside(realRoot, directory);
  const findings: Finding[] = [];
  let scannedFiles = 0;
  for (const file of await listFiles(target)) {
    const name = basename(file);
    const relativeName = toPosix(realRoot, file);
    if (ENV_FILE.test(name)) {
      const ignored = await isIgnoredByGit(file);
      if (ignored !== true) {
        findings.push({
          file: relativeName,
          line: 1,
          rule: 'env-not-ignored',
          message: ignored === false ? 'This .env file is not ignored by git.' : 'This .env file is not in a git repository, so nothing proves it stays uncommitted.',
        });
      }
      continue; // a local .env is where secrets belong; the finding is only whether git would take it
    }
    if (!TEXT_FILE.test(file) || (await stat(file)).size > MAX_FILE_BYTES) continue;
    scannedFiles += 1;
    findings.push(...scanText(await readFile(file, 'utf8'), relativeName));
  }
  return { scannedFiles, findings };
}
