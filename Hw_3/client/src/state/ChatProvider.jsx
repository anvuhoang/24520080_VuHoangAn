import { createContext, useContext, useReducer } from 'react';
import { chatReducer, initialChatState } from './chatReducer.js';

// split, so a component that only sends actions does not render again on every message
const ChatStateContext = createContext(null);
const ChatDispatchContext = createContext(null);

export function ChatProvider({ children }) {
  const [state, dispatch] = useReducer(chatReducer, initialChatState);
  return (
    <ChatDispatchContext value={dispatch}>
      <ChatStateContext value={state}>{children}</ChatStateContext>
    </ChatDispatchContext>
  );
}

export const useChatState = () => useContext(ChatStateContext);
export const useChatDispatch = () => useContext(ChatDispatchContext);
