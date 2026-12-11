import { describe, expect, it, vi } from 'vitest';
import { createApi } from '../src/lib/api.js';
import { readClientConfig } from '../src/lib/config.js';
import { chatReducer, initialChatState, mergeMessages } from '../src/state/chatReducer.js';
import { message } from './fakes.js';

describe('the reducer', () => {
  it('orders by time, drops repeats and keeps the same array when nothing is new', () => {
    const older = message('appeal', 'a');
    const newer = message('appeal', 'b');
    const merged = mergeMessages([newer], [older, newer]);
    expect(merged.map((entry) => entry.text)).toEqual(['a', 'b']);
    expect(mergeMessages(merged, [older])).toBe(merged);
  });

  it('does not change the state it is given, and ignores an unknown room', () => {
    const state = structuredClone(initialChatState);
    chatReducer(state, { type: 'messagesReceived', roomId: 'appeal', messages: [message('appeal', 'a')] });
    expect(state).toEqual(initialChatState);
    expect(chatReducer(state, { type: 'messagesReceived', roomId: 'secret', messages: [] })).toBe(state);
  });
});

describe('the API client', () => {
  it('sends a fresh Bearer token with every request and reports the server reason', async () => {
    let count = 0;
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 401, json: async () => ({ error: 'Sign in again.' }) }));
    const api = createApi({ getToken: async () => `token-${(count += 1)}`, fetchImpl });
    await expect(api.history('appeal')).rejects.toThrow('Sign in again.');
    await expect(api.send('appeal', { text: 'x' })).rejects.toThrow();
    expect(fetchImpl.mock.calls.map(([, options]) => options.headers.Authorization)).toEqual(['Bearer token-1', 'Bearer token-2']);
  });
});

describe('the configuration', () => {
  it('has no fallback: it lists what is missing', () => {
    expect(readClientConfig({ VITE_PUSHER_KEY: 'k' })).toMatchObject({ config: null });
    expect(readClientConfig({ VITE_PUSHER_KEY: 'k' }).missing).toContain('VITE_FIREBASE_API_KEY');
  });
});
