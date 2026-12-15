import { useEffect, useState } from 'react';
import { ResultActions } from './ResultActions';
import { useUi } from '@/i18n/shared';
import { formatBytes } from '@/tools/image/canvas.lib';

interface ImageResultProps {
  blob: Blob;
  filename: string;
  /** Original file size, to show the size delta. */
  originalSize?: number;
  /** A newer result is being computed (live preview): dims this one and says so. */
  updating?: boolean;
}

/** Shows an image result: preview, output size (and % change), download. */
export function ImageResult({ blob, filename, originalSize, updating = false }: ImageResultProps) {
  const ui = useUi();
  const [url, setUrl] = useState('');

  useEffect(() => {
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);

  const reduction =
    originalSize && originalSize > 0 ? Math.round((1 - blob.size / originalSize) * 100) : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-bold uppercase tracking-wide text-muted-foreground">{ui.result}</span>
        <span className="font-mono">{formatBytes(blob.size)}</span>
        {reduction !== null && (
          <span
            className={
              reduction >= 0
                ? 'font-bold text-green-600 dark:text-green-400'
                : 'font-bold text-red-600 dark:text-red-400'
            }
          >
            {reduction >= 0 ? `−${reduction}% ${ui.smaller}` : `+${-reduction}% ${ui.larger}`}
          </span>
        )}
        <span role="status" aria-live="polite" className="text-xs text-muted-foreground">{updating ? ui.updating : ''}</span>
      </div>
      {url && (
        <img
          src={url}
          alt={ui.resultAlt}
          aria-busy={updating}
          className={`max-h-[70vh] w-auto border-2 border-border bg-white transition-opacity ${updating ? 'opacity-60' : ''}`}
        />
      )}
      <ResultActions blob={blob} filename={filename} />
    </div>
  );
}
