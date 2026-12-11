// A LOCAL DOUBLE for Pusher Channels: the small part of the protocol that pusher-js and the server SDK use. It checks
// both signatures (server publish, private channel), so the secret and the channel authorization are really exercised.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';

const same = (given, expected) => given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));

export function startFakePusher({ port, appId, key, secret }) {
  const sign = (text) => createHmac('sha256', secret).update(text).digest('hex');
  const subscribers = new Map();
  let nextSocket = 0;

  const signedByServer = (url, body) => {
    const params = new Map(url.searchParams);
    const given = params.get('auth_signature') ?? '';
    params.delete('auth_signature');
    if (params.get('auth_key') !== key || params.get('body_md5') !== createHash('md5').update(body).digest('hex')) return false;
    const query = [...params.keys()].sort().map((name) => `${name}=${params.get(name)}`).join('&');
    return same(given, sign(`POST\n${url.pathname}\n${query}`));
  };

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      if (req.method !== 'POST' || url.pathname !== `/apps/${appId}/events`) return res.writeHead(404).end();
      if (!signedByServer(url, body)) return res.writeHead(401).end('bad signature');
      const event = JSON.parse(body);
      for (const channel of event.channels ?? [event.channel]) {
        for (const socket of subscribers.get(channel) ?? []) {
          socket.send(JSON.stringify({ event: event.name, channel, data: event.data }));
        }
      }
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
    });
  });

  const sockets = new WebSocketServer({ server });
  sockets.on('connection', (socket, req) => {
    if (!req.url?.startsWith(`/app/${key}`)) return socket.close(4001, 'unknown key');
    const socketId = `1.${(nextSocket += 1)}`;
    const send = (event, data, channel) => socket.send(JSON.stringify({ event, data: JSON.stringify(data), channel }));
    send('pusher:connection_established', { socket_id: socketId, activity_timeout: 120 });
    socket.on('message', (raw) => {
      const { event, data } = JSON.parse(String(raw));
      const channel = data?.channel;
      if (event === 'pusher:ping') send('pusher:pong', {});
      if (event === 'pusher:unsubscribe') subscribers.get(channel)?.delete(socket);
      if (event === 'pusher:subscribe') {
        if (channel.startsWith('private-') && !same(data.auth ?? '', `${key}:${sign(`${socketId}:${channel}`)}`)) {
          return send('pusher:error', { code: 4009, message: 'bad channel signature' });
        }
        subscribers.set(channel, (subscribers.get(channel) ?? new Set()).add(socket));
        send('pusher_internal:subscription_succeeded', {}, channel);
      }
    });
    socket.on('close', () => subscribers.forEach((set) => set.delete(socket)));
  });

  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () =>
      resolve({
        stop: () => {
          for (const socket of sockets.clients) socket.terminate();
          server.close();
        }
      })
    )
  );
}
