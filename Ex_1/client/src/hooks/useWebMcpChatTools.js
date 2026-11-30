// client/src/hooks/useWebMcpChatTools.js
import { useEffect, useRef } from 'react';

export function useWebMcpChatTools(onSendMessage) {
  const sendRef = useRef(onSendMessage);
  sendRef.current = onSendMessage;

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('modelContext' in navigator)) {
      return undefined;
    }

    const modelContext = navigator.modelContext;
    if (typeof modelContext?.registerTool !== 'function') {
      return undefined;
    }

    modelContext.registerTool({
      name: 'sendSupportMessage',
      description: 'Post verified telemetry appeal message to a public room',
      parameters: {
        type: 'object',
        properties: {
          roomId: { type: 'string' },
          messageContent: { type: 'string' },
          authorTag: { type: 'string' }
        },
        required: ['roomId', 'messageContent']
      },
      readOnlyHint: false,
      execute: async ({ roomId, messageContent, authorTag } = {}, client) => {
        const requester =
          typeof client?.requestUserInteraction === 'function'
            ? client
            : modelContext;

        if (typeof requester?.requestUserInteraction !== 'function') {
          throw new Error('Human-in-the-loop consent gate unavailable');
        }

        const confirmed = await requester.requestUserInteraction({
          type: 'confirm',
          reason: `Confirm posting public appeal message to room ${roomId}: "${messageContent}"`
        });

        if (!confirmed) {
          throw new Error('Action canceled by user');
        }

        if (typeof sendRef.current !== 'function') {
          throw new Error('Chat send handler not configured');
        }

        return await sendRef.current({ roomId, messageContent, authorTag });
      }
    });

    return () => {
      modelContext.unregisterTool?.('sendSupportMessage');
    };
  }, []);
}
