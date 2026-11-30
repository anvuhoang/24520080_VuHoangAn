// client/src/hooks/useRealtimeRoom.js
import { useEffect } from 'react';
import { ACTION_TYPES } from '../context/appReducer.js';
import { useAppDispatch } from '../context/AppProvider.jsx';

export function useRealtimeRoom(roomId, { createClient } = {}) {
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (!roomId || typeof createClient !== 'function') return undefined;

    const key = import.meta.env?.VITE_PUSHER_KEY || '';
    const cluster = import.meta.env?.VITE_PUSHER_CLUSTER || 'ap1';
    const client = createClient(key, { cluster });
    const channelName = `room-${roomId}`;
    const channel = client.subscribe(channelName);

    channel.bind('chat-message', (data) => {
      dispatch({ type: ACTION_TYPES.APPEND_MESSAGE, payload: data });
    });

    return () => {
      channel.unbind_all?.();
      client.unsubscribe?.(channelName);
      client.disconnect?.();
    };
  }, [roomId, dispatch, createClient]);
}
