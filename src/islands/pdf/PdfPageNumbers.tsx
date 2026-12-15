import { useState } from 'react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ResultActions } from '@/components/ui/ResultActions';
import { PdfPreview } from '@/components/ui/PdfPreview';
import { useLivePreview } from '@/hooks/useLivePreview';
import { addPageNumbers, extractPageList, getPageCount } from '@/tools/pdf/pdf.lib';
import type { PageNumberPosition } from '@/tools/pdf/layout.lib';
import type { Lang } from '@/i18n/config';

const POSITIONS: PageNumberPosition[] = ['bottom-center', 'bottom-right', 'bottom-left', 'top-center', 'top-right', 'top-left'];

// The live preview stamps only the first few pages, so it stays quick on any file size.
const PREVIEW_PAGES = 3;

const TR: Record<Lang, Record<string, string>> = {
  en: {
    intro: 'Add page numbers to a PDF — choose the position and format, and download the numbered file. Runs in your browser; nothing is uploaded.',
    drop: 'Drop a PDF or click to browse', dropSub: 'Numbered on your device',
    position: 'Position', format: 'Format', startAt: 'Start at', size: 'Font size',
    apply: 'Add page numbers', working: 'Adding…', failed: 'Could not add page numbers.',
    clear: 'Clear', livePreview: 'Live preview', livePreviewFirst: 'Live preview — first {n} of {total} pages',
    'bottom-center': 'Bottom center', 'bottom-right': 'Bottom right', 'bottom-left': 'Bottom left',
    'top-center': 'Top center', 'top-right': 'Top right', 'top-left': 'Top left',
  },
  id: {
    intro: 'Tambahkan nomor halaman ke PDF — pilih posisi dan format, lalu unduh berkas bernomor. Berjalan di browser Anda; tidak ada yang diunggah.',
    drop: 'Letakkan PDF atau klik untuk memilih', dropSub: 'Dinomori di perangkat Anda',
    position: 'Posisi', format: 'Format', startAt: 'Mulai dari', size: 'Ukuran font',
    apply: 'Tambahkan nomor halaman', working: 'Menambahkan…', failed: 'Tidak dapat menambahkan nomor halaman.',
    clear: 'Bersihkan', livePreview: 'Pratinjau langsung', livePreviewFirst: 'Pratinjau langsung — {n} halaman pertama dari {total}',
    'bottom-center': 'Bawah tengah', 'bottom-right': 'Bawah kanan', 'bottom-left': 'Bawah kiri',
    'top-center': 'Atas tengah', 'top-right': 'Atas kanan', 'top-left': 'Atas kiri',
  },
};

const FORMATS = ['{n}', '{n} / {total}', 'Page {n} of {total}', '- {n} -'];

export default function PdfPageNumbers({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [position, setPosition] = useState<PageNumberPosition>('bottom-center');
  const [template, setTemplate] = useState(FORMATS[0]);
  const [startAt, setStartAt] = useState(1);
  const [fontSize, setFontSize] = useState(12);
  const [result, setResult] = useState<{ blob: Blob; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const onDrop = (files: File[]) => {
    const f = files.find(x => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf'));
    if (!f) return;
    setFile(f); setResult(null); setError('');
  };

  // Once per file: the page count and a small PDF of just the first pages.
  const head = useLivePreview(
    file
      ? async () => {
          const total = await getPageCount(file);
          if (total <= PREVIEW_PAGES) return { total, pages: file };
          const first = Array.from({ length: PREVIEW_PAGES }, (_, i) => i + 1);
          const blob = await extractPageList(file, first);
          return { total, pages: new File([blob], file.name, { type: 'application/pdf' }) };
        }
      : null,
    [file],
    { delay: 0 },
  );

  // Live preview: re-stamp the first pages whenever an option changes (debounced).
  // {total} is filled in with the whole document's count, not the excerpt's.
  const headResult = head.result;
  const preview = useLivePreview(
    headResult
      ? () => addPageNumbers(headResult.pages, {
          position, startAt, fontSize, margin: 28,
          template: template.replace(/\{total\}/g, String(headResult.total)),
        })
      : null,
    [headResult, position, template, startAt, fontSize],
    { delay: 600 },
  );

  // The full numbered file is built on request; a build for older options is hidden.
  const key = JSON.stringify([position, template, startAt, fontSize]);
  const apply = async () => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      setResult({ blob: await addPageNumbers(file, { position, template, startAt, fontSize, margin: 28 }), key });
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    } finally {
      setBusy(false);
    }
  };
  const current = result && result.key === key ? result.blob : null;
  const previewError = head.error || preview.error;
  // A short file is previewed whole; a longer one says it shows only its first pages.
  const excerpt = !!headResult && headResult.total > PREVIEW_PAGES;
  const previewLabel = excerpt
    ? t.livePreviewFirst.replace('{n}', String(PREVIEW_PAGES)).replace('{total}', String(headResult.total))
    : t.livePreview;

  const input = 'h-9 border-2 border-border bg-muted px-2 text-sm';

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {!file && (
        <Dropzone onDrop={onDrop} accept="application/pdf" multiple={false}>
          <div className="space-y-1">
            <p className="text-lg font-bold">{t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
      )}

      {file && (
        <>
          <p className="text-sm text-muted-foreground"><span className="font-bold text-foreground">{file.name}</span></p>
          <div className="flex flex-wrap items-end gap-3 text-sm">
            <label className="flex flex-col gap-1">
              <span className="font-bold uppercase tracking-wide text-muted-foreground">{t.position}</span>
              <select value={position} onChange={e => setPosition(e.target.value as PageNumberPosition)} className={input}>
                {POSITIONS.map(p => <option key={p} value={p}>{t[p]}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold uppercase tracking-wide text-muted-foreground">{t.format}</span>
              <select value={template} onChange={e => setTemplate(e.target.value)} className={input}>
                {FORMATS.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold uppercase tracking-wide text-muted-foreground">{t.startAt}</span>
              <input type="number" min={0} value={startAt} onChange={e => setStartAt(Math.max(0, Number(e.target.value)))} className={`${input} w-20`} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-bold uppercase tracking-wide text-muted-foreground">{t.size}</span>
              <input type="number" min={6} max={48} value={fontSize} onChange={e => setFontSize(Math.max(6, Number(e.target.value)))} className={`${input} w-20`} />
            </label>
          </div>

          {preview.result && (
            <PdfPreview source={preview.result} label={previewLabel} showCount={!excerpt} updating={preview.busy || head.busy} />
          )}

          <div className="flex flex-wrap gap-2">
            <Button onClick={apply} disabled={busy}>{busy ? t.working : t.apply}</Button>
            <Button variant="ghost" onClick={() => { setFile(null); setResult(null); setError(''); }}>{t.clear}</Button>
          </div>
        </>
      )}

      {previewError && !error && <Alert variant="error">{previewError}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}
      {current && <ResultActions blob={current} filename={(file?.name.replace(/\.pdf$/i, '') || 'numbered') + '-numbered.pdf'} disabled={busy} />}
    </div>
  );
}
