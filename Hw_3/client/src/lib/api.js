export function createApi({ getToken, fetchImpl = (...args) => fetch(...args) }) {
  async function request(path, { body, signal } = {}) {
    const response = await fetchImpl(path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${await getToken()}`, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || `Request failed (${response.status})`);
    return data;
  }

  return {
    history: (roomId, { signal } = {}) => request(`/api/rooms/${roomId}/messages`, { signal }),
    send: (roomId, message) => request(`/api/rooms/${roomId}/messages`, { body: message }),
    authorizeChannel: ({ socketId, channelName }) =>
      request('/api/pusher/auth', { body: { socket_id: socketId, channel_name: channelName } })
  };
}
