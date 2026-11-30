// client/src/hooks/useEvidenceMcp.js
import { useEffect, useRef } from 'react';

export function useEvidenceMcp(clips = []) {
  const clipsRef = useRef(clips);
  clipsRef.current = clips;

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('modelContext' in navigator)) {
      return undefined;
    }

    const modelContext = navigator.modelContext;
    if (typeof modelContext?.registerTool !== 'function') {
      return undefined;
    }

    modelContext.registerTool({
      name: 'searchEvidenceClips',
      description: 'Query FPS telemetry and handcam clips by player',
      parameters: {
        type: 'object',
        properties: {
          player: { type: 'string' }
        }
      },
      readOnlyHint: true,
      execute: async ({ player } = {}) => {
        const current = Array.isArray(clipsRef.current) ? clipsRef.current : [];
        if (!player || typeof player !== 'string') return current;
        const normalized = player.trim().toLowerCase();
        return current.filter(
          (clip) => String(clip.playerTag || '').toLowerCase() === normalized
        );
      }
    });

    return () => {
      modelContext.unregisterTool?.('searchEvidenceClips');
    };
  }, []);
}
