import { useState } from 'react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { ResultActions } from '@/components/ui/ResultActions';
import { PdfPreview } from '@/components/ui/PdfPreview';
import { Alert } from '@/components/ui/Alert';
import { useLivePreview } from '@/hooks/useLivePreview';
import { rotatePdf } from '@/tools/pdf/pdf.lib';
import type { Lang } from '@/i18n/config';

const TURNS = [
  { deg: 90, label: '90° ↻' },
  { deg: 180, label: '180°' },
  { deg: 270, label: '270° ↺' },
];

/** Above this size the rotation is only rebuilt on request, not on every option change. */
const LIVE_MAX_BYTES = 50 * 1024 * 1024;

const TR: Record<Lang, {
  dropTitle: string;
  dropHint: string;
  rotating: string;
  rotateBtn: string;
  largeHint: string;
  clear: string;
  rotateFailed: string;
}> = {
  en: {
    dropTitle: 'Drop a PDF here or click to browse',
    dropHint: 'Rotate every page clockwise',
    rotating: 'Rotating…',
    rotateBtn: 'Rotate PDF',
    largeHint: 'Large file: the preview updates when you press Rotate PDF.',
    clear: 'Clear',
    rotateFailed: 'Rotate failed',
  },
  id: {
    dropTitle: 'Letakkan PDF di sini atau klik untuk memilih',
    dropHint: 'Putar setiap halaman searah jarum jam',
    rotating: 'Memutar…',
    rotateBtn: 'Putar PDF',
    largeHint: 'Berkas besar: pratinjau diperbarui saat Anda menekan Putar PDF.',
    clear: 'Bersihkan',
    rotateFailed: 'Gagal memutar',
  },
};

export default function PdfRotate({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [turn, setTurn] = useState(90);
  // Huge files: rebuilding on every click would be slow, so keep an explicit button.
  const large = !!file && file.size > LIVE_MAX_BYTES;

  // Normal files: the rotated PDF follows the selected turn (debounced); no button.
  const live = useLivePreview(
    file && !large ? () => rotatePdf(file, turn) : null,
    [file, turn],
    { delay: 600 },
  );

  const [manual, setManual] = useState<{ blob: Blob; turn: number } | null>(null);
  const [manualBusy, setManualBusy] = useState(false);
  const [manualError, setManualError] = useState('');

  const onDrop = (files: File[]) => {
    setFile(files[0] ?? null);
    setManual(null);
    setManualError('');
  };

  const rotate = async () => {
    if (!file) return;
    setManualBusy(true);
    setManualError('');
    try {
      setManual({ blob: await rotatePdf(file, turn), turn });
    } catch (e) {
      setManualError(e instanceof Error ? e.message : t.rotateFailed);
    } finally {
      setManualBusy(false);
    }
  };

  const result = large ? (manual && manual.turn === turn ? manual.blob : null) : live.result;
  const busy = large ? manualBusy : live.busy;
  const error = large ? manualError : live.error;

  return (
    <div className="space-y-4">
      <Dropzone onDrop={onDrop} accept="application/pdf" multiple={false}>
        <div className="space-y-1">
          <p className="text-lg font-bold">{t.dropTitle}</p>
          <p className="text-sm text-muted-foreground">{t.dropHint}</p>
        </div>
      </Dropzone>

      {file && (
        <p className="text-sm font-bold text-foreground">{file.name}</p>
      )}

      <div className="flex flex-wrap gap-2">
        {TURNS.map(({ deg, label }) => (
          <Button
            key={deg}
            variant={turn === deg ? 'primary' : 'secondary'}
            aria-pressed={turn === deg}
            onClick={() => setTurn(deg)}
          >
            {label}
          </Button>
        ))}
      </div>

      {large && <p className="text-xs text-muted-foreground">{t.largeHint}</p>}

      <div className="flex flex-wrap gap-2">
        {large && (
          <Button onClick={rotate} disabled={manualBusy}>
            {manualBusy ? t.rotating : t.rotateBtn}
          </Button>
        )}
        <Button variant="ghost" onClick={() => { setFile(null); setManual(null); setManualError(''); }}>
          {t.clear}
        </Button>
      </div>

      {error && <Alert variant="error">{error}</Alert>}
      {result && (
        <>
          <PdfPreview source={result} updating={busy} />
          <ResultActions blob={result} filename="rotated.pdf" disabled={busy} />
        </>
      )}
    </div>
  );
}
