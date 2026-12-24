// Homework/Hw_6/web/src/useLiveState.ts — the league state, kept current by server-sent events.
// One EventSource; the effect closes it on cleanup. The browser reconnects by itself, so a drop shows as "offline" until it does.
import { useEffect, useState } from 'react';
import { StateSchema, type State } from '@hw6/contracts/api';

export type Connection = 'connecting' | 'live' | 'offline';
export interface Source {
  onmessage: ((event: MessageEvent<string>) => void) | null;
  onopen: ((event: Event) => void) | null;
  onerror: ((event: Event) => void) | null;
  close(): void;
}

// defined once, so its identity never changes and the effect below runs once
const openStream = (): Source => new EventSource('/api/stream');

export function useLiveState(open: () => Source = openStream): { state: State | null; connection: Connection } {
  const [state, setState] = useState<State | null>(null);
  const [connection, setConnection] = useState<Connection>('connecting');

  useEffect(() => {
    const source = open();
    source.onopen = () => setConnection('live');
    source.onerror = () => setConnection('offline');
    source.onmessage = (event) => {
      let json: unknown;
      try {
        json = JSON.parse(event.data);
      } catch {
        return;
      }
      const parsed = StateSchema.safeParse(json);
      // a message that does not match the contract is ignored: the screen keeps the last good state
      if (parsed.success) {
        setState(parsed.data);
        setConnection('live');
      }
    };
    return () => source.close();
  }, [open]);

  return { state, connection };
}
