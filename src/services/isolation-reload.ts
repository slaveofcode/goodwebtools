/** sessionStorage key marking that we already reloaded this path to gain isolation. */
export const ISO_RELOAD_KEY = 'gwt-iso-reload';

/**
 * Set by Base.astro on `astro:after-swap`: this document has been through a client-router
 * navigation. A hard load never sets it.
 */
export const CLIENT_NAV_FLAG = '__gwtClientNav';

type IsoWindow = Pick<Window, 'crossOriginIsolated' | 'location'> & {
  sessionStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  [CLIENT_NAV_FLAG]?: boolean;
};

/**
 * Tools that need cross-origin isolation only get the COOP/COEP headers on a real
 * navigation. If the user arrived via the client router the page is not isolated,
 * so reload once. Returns true when a reload was triggered.
 *
 * - Once the page is isolated, the key is cleared, so a later client-router visit in
 *   the same tab can reload again.
 * - A hard load that is still not isolated (a browser that ignores the headers) is
 *   left alone: reloading cannot help it.
 * - Never loops: the path is recorded first, and a storage failure means no reload.
 */
export function reloadForIsolation(
  needsIsolation: boolean | undefined,
  win: IsoWindow = window as unknown as IsoWindow,
): boolean {
  if (!needsIsolation) return false;
  try {
    if (win.crossOriginIsolated) {
      win.sessionStorage.removeItem(ISO_RELOAD_KEY);
      return false;
    }
    if (!win[CLIENT_NAV_FLAG]) return false;
    const path = win.location.pathname;
    if (win.sessionStorage.getItem(ISO_RELOAD_KEY) === path) return false;
    win.sessionStorage.setItem(ISO_RELOAD_KEY, path);
    win.location.replace(win.location.href);
    return true;
  } catch {
    return false;
  }
}
