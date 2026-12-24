// apps/web/src/state/HubContext.tsx — Split Context: the state and the dispatch live in TWO contexts. A component that only
// sends actions (a button) reads the dispatch context, whose value never changes, so it does not render again when the state does.
// The provider also owns the one real-time subscription of the page.
import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react';
import { parsePulseEvent } from '@s3t/contracts/events';
import type { RealtimeSource } from '../feed/realtime.ts';
import { hubReducer, initialHubState, type HubAction, type HubState } from './hubReducer.ts';

const StateContext = createContext<HubState | null>(null);
const DispatchContext = createContext<Dispatch<HubAction> | null>(null);

export function HubProvider({ realtime, children }: { realtime: RealtimeSource | null; children: ReactNode }) {
  const [state, dispatch] = useReducer(hubReducer, initialHubState);

  useEffect(() => {
    if (!realtime) return undefined;
    return realtime.subscribe((name, payload) => {
      const event = parsePulseEvent(name, payload);
      if (event) dispatch({ type: 'event', event }); // an unknown name or a payload of the wrong shape is dropped
    });
  }, [realtime]);

  return (
    <DispatchContext value={dispatch}>
      <StateContext value={state}>{children}</StateContext>
    </DispatchContext>
  );
}

export function useHubState(): HubState {
  const state = useContext(StateContext);
  if (!state) throw new Error('useHubState must be used inside <HubProvider>.');
  return state;
}

export function useHubDispatch(): Dispatch<HubAction> {
  const dispatch = useContext(DispatchContext);
  if (!dispatch) throw new Error('useHubDispatch must be used inside <HubProvider>.');
  return dispatch;
}
