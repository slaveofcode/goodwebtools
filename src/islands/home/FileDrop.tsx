import { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { objectForFile } from '@/registry/file-object';
import { putDroppedFiles } from '@/services/handoff';
import { localizePath, type Lang } from '@/i18n/config';
import { t } from '@/i18n/ui';

/**
 * Homepage file drop: drop a file anywhere on the page (or tap to choose one) and
 * go to the page for that kind of file, which offers what can be done with it. The
 * file is parked in this browser's IndexedDB, never uploaded.
 */
export default function FileDrop({ lang }: { lang: Lang }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [unknown, setUnknown] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handle(list: FileList | null) {
    const files = list ? [...list] : [];
    if (!files.length) return;
    const slug = objectForFile(files[0].name, files[0].type);
    if (!slug) { setUnknown(files[0].name); return; }
    setUnknown(null);
    setBusy(true); // storing a big video can take a moment
    // If the browser won't store it (private mode, full disk) still go to the page;
    // the visitor just picks the file again in the tool.
    await putDroppedFiles(files).catch(() => {});
    window.location.href = localizePath(`/${slug}/`, lang);
  }

  // The whole page accepts a drop, not just the box.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes('Files');
    const onEnter = (e: DragEvent) => { if (hasFiles(e)) { depth++; setOver(true); } };
    const onLeave = (e: DragEvent) => { if (hasFiles(e) && --depth <= 0) { depth = 0; setOver(false); } };
    const onOver = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setOver(false);
      void handle(e.dataTransfer?.files ?? null);
    };
    document.addEventListener('dragenter', onEnter);
    document.addEventListener('dragleave', onLeave);
    document.addEventListener('dragover', onOver);
    document.addEventListener('drop', onDrop);
    return () => {
      document.removeEventListener('dragenter', onEnter);
      document.removeEventListener('dragleave', onLeave);
      document.removeEventListener('dragover', onOver);
      document.removeEventListener('drop', onDrop);
    };
    // handle only depends on lang, which never changes for this island.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="my-6">
      <label
        aria-busy={busy}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 border-2 border-dashed border-border px-4 py-6 text-center transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-foreground ${over ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}
      >
        <Upload className="h-6 w-6" aria-hidden="true" />
        <span className="font-bold">
          <span className="hidden sm:inline">{t(lang, 'home.drop')}</span>
          <span className="sm:hidden">{t(lang, 'home.dropMobile')}</span>
        </span>
        <span className="text-sm text-muted-foreground">{t(lang, 'home.dropPrivate')}</span>
        <input
          ref={inputRef}
          type="file"
          multiple
          data-testid="file-drop-input"
          className="sr-only"
          onChange={e => { void handle(e.target.files); e.target.value = ''; }}
        />
      </label>
      {/* Always mounted, so screen readers announce the text when it appears. */}
      <p data-testid="drop-unknown" role="status" className="mt-2 text-sm font-bold empty:hidden">
        {busy ? t(lang, 'home.dropBusy') : unknown ? t(lang, 'home.dropUnknown', { name: unknown }) : ''}
      </p>
    </div>
  );
}
