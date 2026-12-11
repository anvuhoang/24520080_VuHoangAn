async function get(path, signal) {
  const response = await fetch(path, { signal });
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) throw new Error(body?.error ?? `Request failed (${response.status})`);
  return body;
}

export const api = {
  reels: ({ signal } = {}) => get('/api/v2/reels', signal),
  chat: ({ signal } = {}) => get('/api/v2/chat', signal),
  telemetry: (id, { signal } = {}) => get(`/api/v2/reels/${encodeURIComponent(id)}/telemetry`, signal),
  banLog: (id, { signal } = {}) => get(`/api/v2/reels/${encodeURIComponent(id)}/ban-log`, signal)
};
