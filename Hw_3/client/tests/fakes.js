import { vi } from 'vitest';

let id = 0;
export const message = (roomId, text, extra = {}) => ({
  _id: `m${String((id += 1)).padStart(4, '0')}`,
  roomId,
  senderUid: 'u2',
  senderName: 'Huong Giang',
  text,
  createdAt: new Date(Date.UTC(2026, 11, 11, 10, 0, id)).toISOString(),
  ...extra
});

// the part of pusher-js the app uses; `clients` lists every socket that was opened
export function fakeRealtime() {
  const clients = [];
  const create = vi.fn(() => {
    const channels = new Map();
    const client = {
      channels,
      connected: true,
      connection: { bind: vi.fn(), unbind_all: vi.fn() },
      subscribe: vi.fn((name) => {
        const handlers = new Map();
        const channel = {
          bind: vi.fn((event, handler) => handlers.set(event, handler)),
          unbind_all: vi.fn(() => handlers.clear()),
          handlers
        };
        channels.set(name, channel);
        return channel;
      }),
      unsubscribe: vi.fn((name) => channels.delete(name)),
      disconnect: vi.fn(() => (client.connected = false)),
      emit: (name, event, data) => channels.get(name)?.handlers.get(event)?.(data)
    };
    clients.push(client);
    return client;
  });
  return { create, clients, live: () => clients.filter((client) => client.connected) };
}

export function fakeServices({ user = { uid: 'u1', name: 'Khiem' }, history = {} } = {}) {
  const realtime = fakeRealtime();
  let listener;
  const auth = {
    onChange: vi.fn((next) => {
      listener = next;
      next(user);
      return () => {};
    }),
    signIn: vi.fn(async () => listener({ uid: 'u1', name: 'Khiem' })),
    signOut: vi.fn(async () => listener(null))
  };
  const api = {
    history: vi.fn(async (roomId) => history[roomId] ?? []),
    send: vi.fn(async (roomId, { text, clientId }) => message(roomId, text, { senderUid: 'u1', clientId }))
  };
  return { services: { auth, api, createRealtime: realtime.create }, realtime, auth, api };
}
