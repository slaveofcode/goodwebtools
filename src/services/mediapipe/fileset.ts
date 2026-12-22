import { FilesetResolver } from '@mediapipe/tasks-vision';

/**
 * Bump when the files under /models/mediapipe/wasm change, or when a bad copy may sit
 * in browser caches: /models is served `immutable` for a year, and the loader was once
 * served without a content type, which browsers cached and then refused to run.
 * The Worker ignores the query string, so the R2 files stay where they are.
 */
export const WASM_VERSION = '2';

/** MediaPipe vision Wasm files from our own /models copy, with cache-busted URLs. */
export async function visionFileset(origin: string = location.origin) {
  const fs = await FilesetResolver.forVisionTasks(new URL('/models/mediapipe/wasm', origin).href);
  const v = (u: string) => `${u}${u.includes('?') ? '&' : '?'}v=${WASM_VERSION}`;
  return { ...fs, wasmLoaderPath: v(fs.wasmLoaderPath), wasmBinaryPath: v(fs.wasmBinaryPath) };
}
