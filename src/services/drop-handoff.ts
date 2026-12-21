// A file dropped on the homepage reaches the chosen tool: the object page links to
// the tool with this hash, and the tool page loads the parked file into its picker.
import { takeDroppedFiles } from './handoff';
import { deliverFiles } from './companion-handoff';

export const DROP_HASH = '#gwt-drop';

/**
 * On a tool page opened with `#gwt-drop`: take the parked files and load them.
 * When the page is about to reload (to gain cross-origin isolation) leave both the
 * files and the hash alone, so the reloaded page can do it. Resolves whether files
 * were delivered.
 */
export async function runDropHandoff(reloading: boolean, root: ParentNode = document): Promise<boolean> {
  if (typeof window === 'undefined' || window.location.hash !== DROP_HASH) return false;
  if (reloading) return false;
  const files = await takeDroppedFiles();
  history.replaceState(history.state, '', window.location.pathname + window.location.search);
  if (!files) return false;
  return deliverFiles(root, files);
}
