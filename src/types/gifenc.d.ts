declare module 'gifenc' {
  type Colors = number[][];
  interface Stream {
    writeFrame(index: Uint8Array, width: number, height: number, options?: { palette?: Colors; delay?: number; transparent?: boolean; transparentIndex?: number; dispose?: number; repeat?: number; first?: boolean }): void;
    finish(): void;
    bytes(): Uint8Array<ArrayBuffer>;
  }
  export function GIFEncoder(options?: { auto?: boolean; initialCapacity?: number }): Stream;
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors: number, options?: { format?: 'rgb565' | 'rgb444' | 'rgba4444'; oneBitAlpha?: boolean | number }): Colors;
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Colors, format?: 'rgb565' | 'rgb444' | 'rgba4444'): Uint8Array;
}
