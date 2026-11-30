// client/tests/useRealtimeRoom.test.jsx
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { AppProvider, useAppState } from '../src/context/AppProvider.jsx';
import { useRealtimeRoom } from '../src/hooks/useRealtimeRoom.js';

function RoomHarness({ roomId, createClient }) {
  useRealtimeRoom(roomId, { createClient });
  const { messages } = useAppState();
  return <output data-testid="count">{messages.length}</output>;
}

describe('useRealtimeRoom WebSocket leak prevention', () => {
  it('maintains exactly 1 active socket connection across 25 incoming messages and tears down cleanly', () => {
    let boundHandler = null;
    const unbindAll = vi.fn();
    const unsubscribe = vi.fn();
    const disconnect = vi.fn();
    const createClient = vi.fn(() => ({
      subscribe: vi.fn(() => ({
        bind: vi.fn((_event, cb) => {
          boundHandler = cb;
        }),
        unbind_all: unbindAll
      })),
      unsubscribe,
      disconnect
    }));

    const { getByTestId, rerender, unmount } = render(
      <AppProvider>
        <RoomHarness roomId="appeal-hub" createClient={createClient} />
      </AppProvider>
    );

    expect(createClient).toHaveBeenCalledTimes(1);

    act(() => {
      for (let i = 1; i <= 25; i += 1) {
        boundHandler({ _id: `m-${i}`, text: `Msg ${i}`, senderName: 'Tester' });
      }
    });

    expect(getByTestId('count')).toHaveTextContent('25');
    // Crucial Lab 5 invariant: 25 messages arrived, still ONLY 1 WebSocket connection created
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(disconnect).not.toHaveBeenCalled();

    // Switching room tears down old socket cleanly
    rerender(
      <AppProvider>
        <RoomHarness roomId="hen-ho-tactical" createClient={createClient} />
      </AppProvider>
    );
    expect(unbindAll).toHaveBeenCalledTimes(1);
    expect(unsubscribe).toHaveBeenCalledWith('room-appeal-hub');
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledTimes(2);

    unmount();
    expect(disconnect).toHaveBeenCalledTimes(2);
  });
});
