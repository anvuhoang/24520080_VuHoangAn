// apps/web/src/dossier/usePetition.ts — sign a petition. The API counts a person once, so a double click or a retry is harmless;
// the answer carries the new total, which goes into the hub state (real-time events for the same dossier merge the same way).
import { useCallback, useState } from 'react';
import { ApiError, signPetition } from '../api/client.ts';
import { useSession } from '../session/SessionContext.tsx';
import { useHubDispatch } from '../state/HubContext.tsx';

export interface PetitionResult {
  signed: boolean;
  alreadySigned: boolean;
  message: string;
}

export function usePetition() {
  const { user } = useSession();
  const dispatch = useHubDispatch();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const sign = useCallback(
    async (dossierId: string): Promise<PetitionResult> => {
      if (!user) {
        const text = 'Sign in to sign the petition.';
        setMessage(text);
        return { signed: false, alreadySigned: false, message: text };
      }
      setBusy(true);
      try {
        const result = await signPetition(await user.getIdToken(), dossierId);
        dispatch({ type: 'petition/counted', id: dossierId, signatures: result.signatures });
        const text = result.alreadySigned ? 'You had already signed this petition.' : 'Thank you. Your signature was counted.';
        setMessage(text);
        return { signed: !result.alreadySigned, alreadySigned: result.alreadySigned, message: text };
      } catch (error) {
        const text = error instanceof ApiError ? error.message : 'Could not sign. Try again.';
        setMessage(text);
        return { signed: false, alreadySigned: false, message: text };
      } finally {
        setBusy(false);
      }
    },
    [user, dispatch]
  );

  return { sign, busy, message };
}
