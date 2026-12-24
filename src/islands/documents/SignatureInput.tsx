import { useEffect, useRef, useState } from 'react';
import SignaturePadLib from 'signature_pad';
import { Button } from '@/components/ui/Button';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, Record<string, string>> = {
  en: { label: 'Signature (optional)', draw: 'Draw', upload: 'Upload image', clear: 'Clear', use: 'Use signature', remove: 'Remove signature', hint: 'Sign with a mouse or finger, then press “Use signature”. A white background on an uploaded image is made transparent.' },
  id: { label: 'Tanda tangan (opsional)', draw: 'Gambar', upload: 'Unggah gambar', clear: 'Bersihkan', use: 'Pakai tanda tangan', remove: 'Hapus tanda tangan', hint: 'Tanda tangani dengan mouse atau jari, lalu tekan “Pakai tanda tangan”. Latar putih pada gambar yang diunggah dibuat transparan.' },
};

/** Turn an uploaded image into a PNG data URL with near-white pixels made transparent. */
async function imageToSignaturePng(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url;
    });
    const scale = Math.min(1, 1200 / img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const data = ctx.getImageData(0, 0, c.width, c.height);
    const p = data.data;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i] > 225 && p[i + 1] > 225 && p[i + 2] > 225) p[i + 3] = 0;
    }
    ctx.putImageData(data, 0, 0);
    return c.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}

export function SignatureInput({ lang = 'en', value, onChange }: { lang?: Lang; value?: string; onChange: (v: string | undefined) => void }) {
  const t = TR[lang] ?? TR.en;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePadLib | null>(null);
  const [empty, setEmpty] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!open || !canvas) return;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    canvas.width = canvas.offsetWidth * ratio;
    canvas.height = canvas.offsetHeight * ratio;
    canvas.getContext('2d')?.scale(ratio, ratio);
    const pad = new SignaturePadLib(canvas, { penColor: '#0b1f6b', minWidth: 1, maxWidth: 2.6 });
    pad.addEventListener('endStroke', () => setEmpty(pad.isEmpty()));
    padRef.current = pad;
    return () => pad.off();
  }, [open]);

  const use = () => {
    const pad = padRef.current;
    if (!pad || pad.isEmpty()) return;
    onChange(pad.toDataURL('image/png'));
    setOpen(false);
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { onChange(await imageToSignaturePng(f)); setOpen(false); } catch { /* not an image */ }
  };

  return (
    <div className="space-y-2 text-xs" data-testid="signature-input">
      <span className="font-semibold">{t.label}</span>
      {value && !open && (
        <div className="flex flex-wrap items-center gap-2">
          <img src={value} alt={t.label} className="h-12 max-w-[10rem] border-2 border-border bg-white object-contain" />
          <Button variant="ghost" className="text-xs" onClick={() => onChange(undefined)}>{t.remove}</Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" className="text-xs" onClick={() => setOpen(o => !o)} aria-pressed={open}>{t.draw}</Button>
        <label className="inline-flex cursor-pointer items-center border-2 border-border bg-muted px-3 py-2 text-xs font-bold uppercase tracking-wide shadow-brutal">
          {t.upload}
          <input type="file" accept="image/*" className="sr-only" onChange={onFile} data-testid="signature-upload" />
        </label>
      </div>
      {open && (
        <div className="space-y-2">
          <div className="w-full max-w-md border-2 border-border bg-white">
            <canvas ref={canvasRef} className="block h-32 w-full touch-none" style={{ cursor: 'crosshair' }} data-testid="signature-canvas" />
          </div>
          <p className="text-muted-foreground">{t.hint}</p>
          <div className="flex gap-2">
            <Button className="text-xs" onClick={use} disabled={empty}>{t.use}</Button>
            <Button variant="ghost" className="text-xs" onClick={() => { padRef.current?.clear(); setEmpty(true); }}>{t.clear}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
