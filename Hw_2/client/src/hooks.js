import { useCallback, useEffect, useRef, useState } from 'react';

// Loads once; aborted when the component goes away. `load` must be stable.
export function useLoaded(load) {
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  useEffect(() => {
    const controller = new AbortController();
    load({ signal: controller.signal }).then(
      (data) => !controller.signal.aborted && setState({ status: 'ready', data, error: '' }),
      (error) => !controller.signal.aborted && setState({ status: 'error', data: null, error: error.message })
    );
    return () => controller.abort();
  }, [load]);
  return state;
}

// One consent question at a time. `requestConsent` resolves with the visitor's answer; a second request while one is
// open is refused, so an agent cannot stack dialogs or swap the question under the visitor's finger.
export function useConsent() {
  const [question, setQuestion] = useState(null);
  const pending = useRef(null);

  const answer = useCallback((accepted) => {
    const resolve = pending.current;
    pending.current = null;
    setQuestion(null);
    resolve?.(accepted);
  }, []);

  const requestConsent = useCallback(
    (draft, { signal } = {}) => {
      if (pending.current) return Promise.reject(new Error('Another confirmation is waiting for the user.'));
      if (signal?.aborted) return Promise.resolve(false);
      return new Promise((resolve) => {
        pending.current = resolve;
        setQuestion(draft);
        signal?.addEventListener('abort', () => pending.current === resolve && answer(false), { once: true });
      });
    },
    [answer]
  );

  useEffect(() => () => pending.current?.(false), []);

  return { question, requestConsent, answer };
}
