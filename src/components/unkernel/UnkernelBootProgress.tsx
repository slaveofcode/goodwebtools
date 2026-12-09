import type { Lang } from '@/i18n/config';
import type { EngineProgress } from '@/services/unkernel/engine';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { COPY } from './copy';

/**
 * First-use progress for hybrid tools: a bar while the Linux image or kernel downloads
 * (when its size is known), else a "starting" line. Renders nothing without progress.
 */
export function UnkernelBootProgress({ lang, progress }: { lang: Lang; progress: EngineProgress | null }) {
  if (!progress) return null;
  const t = COPY[lang];
  const pct = progress.phase !== 'boot' && progress.total ? Math.min(100, (progress.loaded / progress.total) * 100) : null;
  return (
    <div data-testid="unkernel-boot-progress" className="space-y-1">
      {pct !== null
        ? <ProgressBar percent={pct} label={t.downloading} />
        : <p className="text-sm font-bold uppercase tracking-wide">{t.booting}</p>}
    </div>
  );
}
