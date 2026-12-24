// packages/mcp-audit/src/url.ts — which pages the route audit may open. The URL comes from a language model, and the browser runs on
// the machine of the developer: without a limit, a prompt injection could make it read an internal address or a file.
const DEFAULT_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

export class UrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UrlError';
  }
}

// Only http(s) on this machine, unless the owner names more hosts in AUDIT_ALLOWED_HOSTS (comma separated). No credentials in the URL.
export function allowedHosts(env: NodeJS.ProcessEnv = process.env): string[] {
  const extra = (env['AUDIT_ALLOWED_HOSTS'] ?? '').split(',').map((host) => host.trim().toLowerCase()).filter(Boolean);
  return [...DEFAULT_HOSTS, ...extra];
}

export function checkUrl(raw: string, hosts: readonly string[] = allowedHosts()): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UrlError('The URL is not valid.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new UrlError('Only http and https pages can be audited.');
  if (url.username !== '' || url.password !== '') throw new UrlError('A URL with a user name or password is not accepted.');
  if (!hosts.includes(url.hostname.toLowerCase())) throw new UrlError(`The host "${url.hostname}" is not allowed. Audit a page on this machine, or set AUDIT_ALLOWED_HOSTS.`);
  return url;
}
