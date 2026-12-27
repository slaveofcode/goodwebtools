// Hear a sound processor on a playing <audio>/<video> before exporting: the
// element's sound passes through the same code that writes the file.
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { MakeProcessor } from '@/tools/media/audio-fx.lib';
import type { PcmProcessor } from '@/tools/media/time-stretch.lib';

const BLOCK = 4096;

/**
 * Attach to a media element: call `start` from its onPlay. `make` builds the
 * processor (null = leave the sound alone); a new `make` takes over at once.
 */
export function useLiveFx(ref: RefObject<HTMLMediaElement>, make: MakeProcessor | null) {
  const ctxRef = useRef<AudioContext | null>(null);
  const boundTo = useRef<HTMLMediaElement | null>(null);
  const makeRef = useRef(make);
  const proc = useRef<PcmProcessor | null>(null);
  const queue = useRef<Float32Array[][]>([]);
  const offset = useRef(0);

  useEffect(() => { makeRef.current = make; proc.current = null; queue.current = []; offset.current = 0; }, [make]);
  useEffect(() => () => { void ctxRef.current?.close().catch(() => {}); ctxRef.current = null; }, []);

  return useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (boundTo.current !== el) {
      void ctxRef.current?.close().catch(() => {});
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      // Works in every browser without a separate worklet file; 4096 samples is plenty of slack.
      const node = ctx.createScriptProcessor(BLOCK, 2, 2);
      node.onaudioprocess = e => {
        const input = [e.inputBuffer.getChannelData(0), e.inputBuffer.getChannelData(1)];
        const output = [e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1)];
        if (!makeRef.current) { output.forEach((o, c) => o.set(input[c])); return; }
        proc.current ??= makeRef.current(ctx.sampleRate, 2);
        // Copy: the browser reuses its buffers.
        const made = proc.current.push(input.map(x => x.slice()));
        if (made[0].length) queue.current.push(made);
        const have = queue.current.reduce((n, q) => n + q[0].length, 0) - offset.current;
        // The processor's delay shows as silence once, at the very start.
        let at = Math.max(0, BLOCK - have);
        output.forEach(o => o.fill(0, 0, at));
        while (at < BLOCK && queue.current.length) {
          const head = queue.current[0], n = Math.min(BLOCK - at, head[0].length - offset.current);
          output.forEach((o, c) => o.set(head[c].subarray(offset.current, offset.current + n), at));
          at += n; offset.current += n;
          if (offset.current >= head[0].length) { queue.current.shift(); offset.current = 0; }
        }
      };
      ctx.createMediaElementSource(el).connect(node);
      node.connect(ctx.destination);
      ctxRef.current = ctx;
      boundTo.current = el;
    }
    void ctxRef.current?.resume();
  }, [ref]);
}
