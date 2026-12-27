import type { CSSProperties } from 'react';
import { Download, Plus, X } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dropzone } from '@/components/ui/Dropzone';
import { ProgressBar } from '@/components/ui/ProgressBar';
import type { Lang } from '@/i18n/config';
import type { BatchItem, ImageBatch } from './useImageBatch';

const TR: Record<Lang, {
  drop: string; dropSub: string; opening: string; add: string; clear: string; pick: (name: string) => string; remove: (name: string) => string;
  saveOne: string; saveAll: (n: number) => string; saving: string; failed: (name: string) => string; pictures: string;
}> = {
  en: {
    drop: 'Drop pictures here or click to browse', dropSub: 'One or many · or paste (Ctrl/⌘ V)', opening: 'Opening…', add: 'Add more', clear: 'Start over', pick: n => `Show ${n}`, remove: n => `Remove ${n}`,
    saveOne: 'Download', saveAll: n => `Download all ${n} (ZIP)`, saving: 'Saving', failed: n => `${n}:`, pictures: 'Pictures',
  },
  id: {
    drop: 'Letakkan gambar di sini atau klik untuk memilih', dropSub: 'Satu atau banyak · atau tempel (Ctrl/⌘ V)', opening: 'Membuka…', add: 'Tambah lagi', clear: 'Mulai lagi', pick: n => `Tampilkan ${n}`, remove: n => `Hapus ${n}`,
    saveOne: 'Unduh', saveAll: n => `Unduh semua ${n} (ZIP)`, saving: 'Menyimpan', failed: n => `${n}:`, pictures: 'Gambar',
  },
};

/** The first drop area, and what went wrong with files. */
export function BatchDrop<S>({ batch, lang, accept = 'image/*,.heic,.heif', title, sub }: { batch: ImageBatch<S>; lang: Lang; accept?: string; title?: string; sub?: string }) {
  const t = TR[lang] ?? TR.en;
  return (
    <>
      {!batch.items.length && !batch.opening && (
        <Dropzone onDrop={batch.add} accept={accept} multiple>
          <div className="space-y-1">
            <p className="text-lg font-bold">{title ?? t.drop}</p>
            <p className="text-sm text-muted-foreground">{sub ?? t.dropSub}</p>
          </div>
        </Dropzone>
      )}
      {batch.opening > 0 && <p role="status" className="animate-pulse text-sm text-muted-foreground">{t.opening}</p>}
      {batch.failures.map(f => <Alert key={f.id} variant="error"><strong className="break-all">{t.failed(f.name)}</strong> {f.message}</Alert>)}
    </>
  );
}

/** The row of pictures, with a button to add more. */
export function BatchStrip<S>({ batch, lang, accept = 'image/*,.heic,.heif', thumbStyle }: { batch: ImageBatch<S>; lang: Lang; accept?: string; thumbStyle?: (item: BatchItem<S>) => CSSProperties }) {
  const t = TR[lang] ?? TR.en;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul aria-label={t.pictures} className="flex min-w-0 max-w-full gap-2 overflow-x-auto p-1">
        {batch.items.map(x => (
          <li key={x.id} className="relative shrink-0">
            <button type="button" aria-label={t.pick(x.file.name)} aria-pressed={x.id === batch.current?.id} onClick={() => batch.setCurrentId(x.id)} title={x.file.name}
              className={`flex h-20 w-20 items-center justify-center overflow-hidden border-2 bg-muted ${x.id === batch.current?.id ? 'border-accent ring-2 ring-accent' : 'border-border'}`}>
              <img src={x.thumb} alt="" className="max-h-14 max-w-14 object-contain" style={thumbStyle?.(x)} />
            </button>
            <button type="button" aria-label={t.remove(x.file.name)} onClick={() => batch.remove(x.id)} className="absolute right-0 top-0 border-2 border-border bg-background p-0.5"><X className="h-3 w-3" /></button>
          </li>
        ))}
      </ul>
      <label className="inline-flex cursor-pointer items-center gap-1 border-2 border-border bg-muted px-3 py-2 text-xs font-bold focus-within:ring-2 focus-within:ring-accent">
        <Plus className="h-4 w-4" />{t.add}
        <input type="file" multiple accept={accept} className="sr-only" onChange={e => { void batch.add([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </label>
      <Button variant="ghost" onClick={batch.clear}>{t.clear}</Button>
    </div>
  );
}

/** Download this picture, or all of them. */
export function BatchSave<S>({ batch, lang, suffix, render }: { batch: ImageBatch<S>; lang: Lang; suffix: string; render: (item: BatchItem<S>) => Promise<{ blob: Blob; ext: string }> }) {
  const t = TR[lang] ?? TR.en;
  const busy = batch.progress !== null || batch.opening > 0, many = batch.items.length > 1;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {many && <Button disabled={busy} onClick={() => void batch.save(batch.items, suffix, render)}><Download className="h-4 w-4" />{t.saveAll(batch.items.length)}</Button>}
        <Button variant={many ? 'secondary' : 'primary'} disabled={busy || !batch.current} onClick={() => { if (batch.current) void batch.save([batch.current], suffix, render); }}><Download className="h-4 w-4" />{t.saveOne}</Button>
      </div>
      {batch.progress && batch.progress.total > 1 && <ProgressBar percent={(batch.progress.done / batch.progress.total) * 100} label={`${t.saving} ${batch.progress.done}/${batch.progress.total}`} />}
    </div>
  );
}

export const checker = 'bg-[repeating-conic-gradient(#ccc_0_25%,#fff_0_50%)] bg-[length:16px_16px]';
export const legend = 'text-sm font-bold uppercase tracking-wide';
export const field = 'w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';

/** A row of buttons where one is chosen. */
export function Choice<T extends string | number>({ label, value, options, onChange, hideLabel }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; hideLabel?: boolean }) {
  return (
    <div role="group" aria-label={label} className="space-y-1">
      {!hideLabel && <span className="block text-xs font-bold">{label}</span>}
      <div className="flex flex-wrap gap-2">
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
            className={`border-2 border-border px-3 py-1.5 text-sm font-bold ${v === value ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}>{text}</button>
        ))}
      </div>
    </div>
  );
}

/** A labelled slider with its value next to the name. */
export function Slider({ label, value, min, max, step = 1, unit = '', onChange, hint }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; hint?: string }) {
  return (
    <label className="block space-y-1 text-xs font-bold">
      <span className="flex justify-between gap-2"><span>{label}</span><span className="tabular-nums">{value}{unit}</span></span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} className="w-full accent-accent" />
      {hint && <span className="block font-normal text-muted-foreground">{hint}</span>}
    </label>
  );
}
