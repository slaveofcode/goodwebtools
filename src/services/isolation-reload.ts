/** sessionStorage key marking that we already reloaded this path to gain isolation. */
export const ISO_RELOAD_KEY = 'gwt-iso-reload';

/**
 * Tools that need cross-origin isolation only get the COOP/COEP headers on a real
 * navigation. If the user arrived via the client router the page is not isolated,
 * so reload once. Returns true when a reload was triggered. Never loops: the path
 * is recorded first, and a storage failure means no reload.
 */
export function reloadForIsolation(
  needsIsolation: boolean | undefined,
  win: Pick<Window, 'crossOriginIsolated' | 'location'> & { sessionStorage: Storage } = window,
): boolean {
  if (!needsIsolation || win.crossOriginIsolated) return false;
  try {
    const path = win.location.pathname;
    if (win.sessionStorage.getItem(ISO_RELOAD_KEY) === path) return false;
    win.sessionStorage.setItem(ISO_RELOAD_KEY, path);
    win.location.replace(win.location.href);
    return true;
  } catch {
    return false;
  }
}
