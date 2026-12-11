// Pure: no I/O, no clock, no mutation.
export const initialChatState = {
  roomId: 'appeal',
  drawerOpen: false,
  connection: 'connecting',
  messages: { appeal: [], tactical: [] },
  loadErrors: { appeal: '', tactical: '' }
};

// the same message can arrive from the send answer, the channel and the history
export function mergeMessages(current, incoming) {
  const byId = new Map(current.map((message) => [message._id, message]));
  const fresh = incoming.filter((message) => !byId.has(message._id));
  if (fresh.length === 0) return current;
  for (const message of fresh) byId.set(message._id, message);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a._id.localeCompare(b._id));
}

export function chatReducer(state, action) {
  switch (action.type) {
    case 'roomSelected':
      return { ...state, roomId: action.roomId, drawerOpen: false };
    case 'drawerToggled':
      return { ...state, drawerOpen: action.open ?? !state.drawerOpen };
    case 'connectionChanged':
      return { ...state, connection: action.connection };
    case 'messagesReceived': {
      const current = state.messages[action.roomId];
      if (!current) return state;
      const merged = mergeMessages(current, action.messages);
      if (merged === current && !state.loadErrors[action.roomId]) return state;
      return {
        ...state,
        messages: { ...state.messages, [action.roomId]: merged },
        loadErrors: { ...state.loadErrors, [action.roomId]: '' }
      };
    }
    case 'loadFailed':
      return { ...state, loadErrors: { ...state.loadErrors, [action.roomId]: action.error } };
    default:
      return state;
  }
}
