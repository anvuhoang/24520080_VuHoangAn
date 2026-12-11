import { useCallback, useEffect, useState } from 'react';

// Loads once and again on retry(). The request is aborted when the component goes away or a retry replaces it.
// `load` must be a stable function (a module-level one).
export function useAsync(load) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });

  useEffect(() => {
    const controller = new AbortController();
    load({ signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: 'ready', data, error: '' });
      },
      (error) => {
        if (!controller.signal.aborted) setState({ status: 'error', data: null, error: error.message });
      }
    );
    return () => controller.abort();
  }, [load, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading', data: null, error: '' });
    setAttempt((value) => value + 1);
  }, []);

  const update = useCallback((change) => setState((current) => ({ ...current, data: change(current.data) })), []);

  return { ...state, retry, update };
}
