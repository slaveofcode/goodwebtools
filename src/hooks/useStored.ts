import { useEffect, useRef, useState } from 'react';

/**
 * State kept in localStorage. The first render always uses `initial` (so it matches
 * the server's markup); the stored value is merged in after hydration when `valid` accepts it.
 */
export function useStored<T>(key: string, initial: T, valid: (v: unknown) => v is T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [value, setValue] = useState<T>(initial);
  const first = useRef(true);
  useEffect(() => {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (valid(v)) setValue(v);
    } catch { /* private mode or an old draft */ }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode or full */ }
  }, [key, value]);
  return [value, setValue];
}
