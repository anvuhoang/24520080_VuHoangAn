import { useEffect } from 'react';
import { useChatDispatch } from '../state/ChatProvider.jsx';

// History plus live messages of one room. Never depends on the messages, so a new message re-binds nothing.
export function useRealtimeRoom({ client, api, roomId }) {
  const dispatch = useChatDispatch();

  useEffect(() => {
    const controller = new AbortController();
    const load = (report) =>
      api.history(roomId, { signal: controller.signal }).then(
        (messages) => !controller.signal.aborted && dispatch({ type: 'messagesReceived', roomId, messages }),
        (error) => report && !controller.signal.aborted && dispatch({ type: 'loadFailed', roomId, error: error.message })
      );
    // read at once, so the room is not empty when the socket cannot connect
    load(true);

    const name = `private-room-${roomId}`;
    const channel = client?.subscribe(name);
    channel?.bind('chat-message', (message) => dispatch({ type: 'messagesReceived', roomId, messages: [message] }));
    // also fires after a reconnect: read what was sent while the socket was down
    channel?.bind('pusher:subscription_succeeded', () => load(false));

    return () => {
      controller.abort();
      if (!channel) return;
      channel.unbind_all();
      client.unsubscribe(name);
    };
  }, [client, api, roomId, dispatch]);
}
