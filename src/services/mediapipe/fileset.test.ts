import { describe, it, expect, vi } from 'vitest';

vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: {
    forVisionTasks: async (base: string) => ({
      wasmLoaderPath: `${base}/vision_wasm_internal.js`,
      wasmBinaryPath: `${base}/vision_wasm_internal.wasm`,
    }),
  },
}));

const { visionFileset, WASM_VERSION } = await import('./fileset');

describe('visionFileset', () => {
  it('loads from our /models copy', async () => {
    const f = await visionFileset('https://goodwebtools.com');
    expect(f.wasmLoaderPath.startsWith('https://goodwebtools.com/models/mediapipe/wasm/vision_wasm_internal.js')).toBe(true);
  });
  it('versions the loader and binary URLs so a badly cached copy is never reused', async () => {
    const f = await visionFileset('https://goodwebtools.com');
    expect(f.wasmLoaderPath).toMatch(new RegExp(`\\.js\\?v=${WASM_VERSION}$`));
    expect(f.wasmBinaryPath).toMatch(new RegExp(`\\.wasm\\?v=${WASM_VERSION}$`));
  });
});
