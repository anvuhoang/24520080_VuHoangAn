import { useEffect, useState } from 'react';
import { useChatDispatch } from '../state/ChatProvider.jsx';

// ONE client, so one WebSocket, for as long as somebody is signed in. Switching rooms only changes subscriptions.
export function useRealtimeClient(createRealtime) {
  const dispatch = useChatDispatch();
  const [client, setClient] = useState(null);

  useEffect(() => {
    const created = createRealtime();
    created.connection.bind('state_change', ({ current }) => dispatch({ type: 'connectionChanged', connection: current }));
    setClient(created);
    return () => {
      created.connection.unbind_all();
      created.disconnect();
      setClient(null);
    };
  }, [createRealtime, dispatch]);

  return client;
}
