// Exercise/Ex_3/e2e/fake-pusher.ts — a TEST DOUBLE for Pusher Channels, used only by the end-to-end tests: the small part of the
// protocol that pusher-js and the server SDK use. It checks the server's signature, so the Pusher secret is exercised.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';

export interface FakePusherOptions {
  port: number;
  appId: string;
  key: string;
  secret: string;
}

function signedByServer(url: URL, body: string, options: FakePusherOptions): boolean {
  const params = new Map(url.searchParams);
  const given = params.get('auth_signature') ?? '';
  params.delete('auth_signature');
  if (params.get('auth_key') !== options.key || params.get('body_md5') !== createHash('md5').update(body).digest('hex')) return false;
  const query = [...params.keys()].sort().map((name) => `${name}=${params.get(name)}`).join('&');
  const expected = createHmac('sha256', options.secret).update(`POST\n${url.pathname}\n${query}`).digest('hex');
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export function startFakePusher(options: FakePusherOptions): Promise<Server> {
  const subscribers = new Map<string, Set<WebSocket>>();

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      if (req.method !== 'POST' || url.pathname !== `/apps/${options.appId}/events`) return res.writeHead(404).end();
      if (!signedByServer(url, body, options)) return res.writeHead(401).end('bad signature');
      const event = JSON.parse(body) as { name: string; data: string; channel?: string; channels?: string[] };
      for (const channel of event.channels ?? [event.channel ?? '']) {
        for (const socket of subscribers.get(channel) ?? []) socket.send(JSON.stringify({ event: event.name, channel, data: event.data }));
      }
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
    });
  });

  new WebSocketServer({ server }).on('connection', (socket, req) => {
    if (!req.url?.startsWith(`/app/${options.key}`)) return socket.close(4001, 'unknown key');
    const send = (event: string, data: unknown, channel?: string) => socket.send(JSON.stringify({ event, data: JSON.stringify(data), ...(channel ? { channel } : {}) }));
    send('pusher:connection_established', { socket_id: '1.1', activity_timeout: 120 });
    socket.on('message', (raw) => {
      const message = JSON.parse(String(raw)) as { event: string; data?: { channel?: string } };
      const channel = message.data?.channel ?? '';
      if (message.event === 'pusher:ping') send('pusher:pong', {});
      if (message.event === 'pusher:subscribe') {
        subscribers.set(channel, (subscribers.get(channel) ?? new Set()).add(socket));
        send('pusher_internal:subscription_succeeded', {}, channel);
      }
      if (message.event === 'pusher:unsubscribe') subscribers.get(channel)?.delete(socket);
    });
    socket.on('close', () => subscribers.forEach((set) => set.delete(socket)));
    return undefined;
  });

  return new Promise((resolve) => server.listen(options.port, '127.0.0.1', () => resolve(server)));
}
