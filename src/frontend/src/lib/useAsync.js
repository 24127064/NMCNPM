import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from './apiClient';

/**
 * Runs `load()` on mount and whenever `deps` change; ignores responses that arrive after a newer request.
 * @returns {{ data: any, error: string, loading: boolean, reload: () => void, setData: Function, errorObj: any }}
 */
export function useAsync(load, deps) {
  const [state, setState] = useState({ data: null, error: '', errorObj: null, loading: true });
  const requestId = useRef(0);
  const [tick, setTick] = useState(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);

  useEffect(() => {
    const id = ++requestId.current;
    setState((s) => ({ ...s, loading: true, error: '', errorObj: null }));
    Promise.resolve()
      .then(run)
      .then(
        (data) => id === requestId.current && setState({ data, error: '', errorObj: null, loading: false }),
        (err) => id === requestId.current && setState({ data: null, error: errorMessage(err), errorObj: err, loading: false }),
      );
  }, [run, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }));
  }, []);

  return { ...state, reload, setData };
}

/** Reads a one-off message passed through navigation state ({ state: { flash: '...' } }). */
export function useFlash(location) {
  const [flash, setFlash] = useState(location.state?.flash || '');
  useEffect(() => {
    if (location.state?.flash) setFlash(location.state.flash);
  }, [location.state]);
  return [flash, () => setFlash('')];
}
