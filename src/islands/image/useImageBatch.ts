import { useCallback, useEffect, useRef, useState } from 'react';
import { usePasteImage } from '@/hooks/usePasteImage';
import { createZip } from '@/tools/files/zip.lib';
import { decodeImage } from '@/tools/image/decode.lib';
import { fitOutput, imageError, newCanvas, stem, uniqueName } from '@/tools/image/batch.lib';
import { downloadService } from '@/services/download';
import type { Lang } from '@/i18n/config';

const PREVIEW = 1000, THUMB = 144;

/** A small copy to show and work on while the settings change. Canvas text and thumbs come from it. */
export interface Opened { preview: HTMLCanvasElement; width: number; height: number }
export interface BatchItem<S> extends Opened { id: number; file: File; thumb: string; settings: S }
export interface Failure { id: number; name: string; message: string }

/** Open a picture the way people see it (camera rotation applied) with a preview of at most 1000 px. */
export async function openImage(file: File): Promise<Opened> {
  const d = await decodeImage(file, (w, h) => fitOutput(w, h, 'image/png'));
  try {
    const k = Math.min(1, PREVIEW / Math.max(d.width, d.height));
    const { canvas, ctx } = newCanvas(Math.max(1, Math.round(d.width * k)), Math.max(1, Math.round(d.height * k)));
    ctx.drawImage(d.source, 0, 0, canvas.width, canvas.height);
    return { preview: canvas, width: d.width, height: d.height };
  } finally { d.close(); }
}

function thumbOf(c: HTMLCanvasElement): string {
  const k = Math.min(1, THUMB / Math.max(c.width, c.height));
  const { canvas, ctx } = newCanvas(Math.max(1, Math.round(c.width * k)), Math.max(1, Math.round(c.height * k)));
  ctx.drawImage(c, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL();
}

/**
 * Several pictures, each with its own settings `S`: opening, choosing one to look
 * at, changing one or all, and saving one file or a ZIP of all of them.
 */
export function useImageBatch<S>({ initial, lang, open = openImage, accepts = f => f.type.startsWith('image/') || /\.(hei[cf]|jpe?g|png|webp|gif|bmp|avif|svg|tiff?)$/i.test(f.name) }: {
  initial: S; lang: Lang; open?: (file: File) => Promise<Opened>; accepts?: (file: File) => boolean;
}) {
  const [items, setItems] = useState<BatchItem<S>[]>([]);
  const [currentId, setCurrentId] = useState(0);
  const [failures, setFailures] = useState<Failure[]>([]);
  const [opening, setOpening] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const nextId = useRef(1);
  const era = useRef(0); // goes up on "clear", so files still being opened don't come back

  useEffect(() => () => { era.current++; }, []);

  const add = async (files: File[]) => {
    const mine = era.current, list = files.filter(accepts);
    setFailures([]);
    if (!list.length && files.length) { setFailures([{ id: nextId.current++, name: files[0].name, message: imageError(null, lang) }]); return; }
    setOpening(n => n + list.length);
    for (const file of list) {
      const id = nextId.current++;
      try {
        const opened = await open(file);
        if (mine !== era.current) return;
        setItems(old => [...old, { id, file, ...opened, thumb: thumbOf(opened.preview), settings: initial }]);
        setCurrentId(cur => cur || id);
      } catch (e) {
        if (mine !== era.current) return;
        setFailures(old => [...old, { id, name: file.name, message: imageError(e, lang) }]);
      }
      setOpening(n => Math.max(0, n - 1));
    }
  };
  const addRef = useRef(add);
  addRef.current = add;
  usePasteImage(useCallback((f: File) => { void addRef.current([f]); }, []));

  const clear = () => { era.current++; setItems([]); setCurrentId(0); setFailures([]); setOpening(0); setProgress(null); };
  const remove = (id: number) => {
    const at = items.findIndex(x => x.id === id), rest = items.filter(x => x.id !== id);
    setItems(rest);
    if (id === currentId) setCurrentId(rest[Math.min(at, rest.length - 1)]?.id ?? 0);
  };
  const update = (change: (s: S) => S, which: 'all' | number) =>
    setItems(old => old.map(x => (which === 'all' || x.id === which ? { ...x, settings: change(x.settings) } : x)));

  /** Put the pictures in another order. */
  const arrange = (change: (list: BatchItem<S>[]) => BatchItem<S>[]) => setItems(old => change([...old]));

  /** Render and save the given pictures: one file as it is, more as a ZIP. */
  const save = async (list: BatchItem<S>[], suffix: string, render: (item: BatchItem<S>) => Promise<{ blob: Blob; ext: string }>) => {
    const mine = era.current, used = new Set<string>(), out: { name: string; blob: Blob }[] = [], failed: Failure[] = [];
    setFailures([]); setProgress({ done: 0, total: list.length });
    for (const item of list) {
      try {
        const { blob, ext } = await render(item);
        out.push({ name: uniqueName(`${stem(item.file.name)}${suffix}.${ext}`, used), blob });
      } catch (e) {
        failed.push({ id: item.id, name: item.file.name, message: imageError(e, lang) });
      }
      if (mine !== era.current) return;
      setProgress({ done: out.length + failed.length, total: list.length });
    }
    setFailures(failed); setProgress(null);
    if (out.length === 1) await downloadService.download(out[0].blob, out[0].name);
    else if (out.length) {
      const zip = createZip(await Promise.all(out.map(async o => ({ name: o.name, data: new Uint8Array(await o.blob.arrayBuffer()) }))));
      await downloadService.download(new Blob([zip as BlobPart], { type: 'application/zip' }), `images${suffix}.zip`);
    }
  };

  const current = items.find(x => x.id === currentId) ?? items[0] ?? null;
  return { items, current, setCurrentId, failures, opening, progress, add, clear, remove, update, arrange, save };
}
export type ImageBatch<S> = ReturnType<typeof useImageBatch<S>>;
