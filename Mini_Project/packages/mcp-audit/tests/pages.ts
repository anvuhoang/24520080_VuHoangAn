// packages/mcp-audit/tests/pages.ts — two pages served from this machine: one a screen reader can use and one it cannot.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export const GOOD_PAGE = `<!doctype html><html lang="en"><head><title>Evidence</title></head><body>
<h1>Evidence</h1><h2>Latest</h2>
<button type="button" aria-label="Like">+</button>
<a href="/about">About</a>
<img src="/a.png" alt="The replay at round 14"><img src="/b.png" alt="">
<label>Description <input type="text"></label>
</body></html>`;

export const BAD_PAGE = `<!doctype html><html><head><title></title></head><body>
<h1>One</h1><h1>Two</h1><h4>Skipped</h4>
<button></button>
<a href="/x"><img src="/a.png"></a>
<img src="/b.png">
<input type="text"><select></select>
</body></html>`;

export const BAD_RULES = ['heading-skip', 'img-without-alt', 'missing-lang', 'missing-title', 'multiple-h1', 'unlabeled-control', 'unnamed-button', 'unnamed-link'];

export interface Pages {
  origin: string;
  close: () => Promise<void>;
  hits: string[];
}

// 127.0.0.1 on a free port. `/redirect` sends the browser to another host, `/outside` loads a script from another host.
export async function servePages(): Promise<Pages> {
  const hits: string[] = [];
  const server: Server = createServer((req, res) => {
    hits.push(req.url ?? '');
    const send = (body: string) => res.writeHead(200, { 'Content-Type': 'text/html' }).end(body);
    if (req.url === '/good') return send(GOOD_PAGE);
    if (req.url === '/bad') return send(BAD_PAGE);
    if (req.url === '/redirect') return res.writeHead(302, { Location: 'http://example.invalid/' }).end();
    if (req.url === '/outside') return send(`${GOOD_PAGE}<script src="http://example.invalid/x.js"></script><img src="http://example.invalid/pixel.png" alt="p">`);
    return res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { origin, hits, close: () => new Promise((resolve) => server.close(() => resolve())) };
}
