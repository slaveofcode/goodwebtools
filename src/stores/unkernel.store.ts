import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'gwt-unkernel';
export const UNKERNEL_EVENT = 'gwt:unkernel';

// Set only when a write to storage failed: the choice then holds in memory for this page
// session (it won't persist across reloads), so the switch still works.
let memoryOverride: boolean | null = null;

/** Whether hybrid tools should use the Linux engine. Defaults to on. */
export function isUnkernelEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  if (memoryOverride !== null) return memoryOverride;
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

export function setUnkernelEnabled(on: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
    memoryOverride = null;
  } catch {
    memoryOverride = on;
  }
  window.dispatchEvent(new Event(UNKERNEL_EVENT));
}

function subscribe(cb: () => void): () => void {
  window.addEventListener(UNKERNEL_EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(UNKERNEL_EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

export function useUnkernelEnabled(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, isUnkernelEnabled, () => true);
  const set = useCallback((v: boolean) => setUnkernelEnabled(v), []);
  return [on, set];
}
