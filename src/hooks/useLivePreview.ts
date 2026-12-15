import { useEffect, useRef, useState, type DependencyList } from 'react';

export interface LivePreview<T> {
  /** The latest finished result. Kept while a newer one is computed, so the preview doesn't flicker. */
  result: T | null;
  /** A computation is pending (debouncing or running). */
  busy: boolean;
  /** The message of the last failed run; cleared when the next run starts. */
  error: string;
}

/**
 * Recompute a preview whenever `deps` change, after `delay` ms of quiet. Pass `null`
 * as `compute` when the inputs aren't ready (no file yet): the result is cleared.
 * Each run gets an AbortSignal that fires when a newer run supersedes it, and the
 * result of a superseded run is dropped.
 */
export function useLivePreview<T>(
  compute: ((signal: AbortSignal) => Promise<T>) | null,
  deps: DependencyList,
  { delay = 250 }: { delay?: number } = {},
): LivePreview<T> {
  const [state, setState] = useState<LivePreview<T>>({ result: null, busy: false, error: '' });
  const fn = useRef(compute);
  fn.current = compute;

  useEffect(() => {
    const run = fn.current;
    if (!run) {
      setState({ result: null, busy: false, error: '' });
      return;
    }
    setState(s => (s.busy && !s.error ? s : { ...s, busy: true, error: '' }));
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      run(ctl.signal).then(
        result => { if (!ctl.signal.aborted) setState({ result, busy: false, error: '' }); },
        (e: unknown) => {
          if (ctl.signal.aborted) return;
          setState({ result: null, busy: false, error: e instanceof Error ? e.message : String(e) });
        },
      );
    }, delay);
    return () => { clearTimeout(timer); ctl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, compute === null]);

  return state;
}
