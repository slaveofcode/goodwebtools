import { useEffect, useRef, useState } from 'react';
import { FlipHorizontal, FlipVertical, RotateCcw, RotateCw } from 'lucide-react';
import { decodeImage } from '@/tools/image/decode.lib';
import { encode, fitOutput, newCanvas, outputType, type OutFormat } from '@/tools/image/batch.lib';
import { flip, isUntouched, normalize, plan, setAngle, START, totalAngle, turnBy, type Turn } from '@/tools/image/image-rotate.lib';
import { BatchDrop, BatchSave, BatchStrip, checker, Choice, field } from './BatchParts';
import { useImageBatch, type BatchItem } from './useImageBatch';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; apply: string; all: string; one: string; left: string; right: string; half: string; flipH: string; flipV: string;
  angle: string; angleBox: string; angleHint: string; undo: string; corners: string; fill: string; cut: string; back: string; see: string; format: string; same: string;
  size: (w: number, h: number) => string; preview: string; grid: string; quality: string;
}> = {
  en: {
    intro: 'Turn sideways photos upright, straighten a crooked horizon, or mirror pictures — one at a time or all together. Nothing is uploaded.',
    apply: 'Apply to', all: 'All pictures', one: 'Only this one', left: 'Turn left', right: 'Turn right', half: 'Turn 180°', flipH: 'Mirror left–right', flipV: 'Flip upside down',
    angle: 'Any angle', angleBox: 'Angle in degrees', angleHint: 'Slide to straighten, or type an angle. Positive turns clockwise.', undo: 'Undo changes',
    corners: 'Corners of a tilted picture', fill: 'Keep the whole picture', cut: 'Cut the corners off', back: 'Corner colour', see: 'See-through (PNG and WebP)', format: 'Save as', same: 'Same as the original',
    size: (w, h) => `New size: ${w}×${h} px`, preview: 'Preview', grid: 'Show guide lines', quality: 'JPG and WebP are saved at high quality (95%). Location and camera info are left out of the new file.',
  },
  id: {
    intro: 'Tegakkan foto yang miring atau tidur, luruskan garis cakrawala, atau cerminkan gambar — satu per satu atau sekaligus. Tidak ada yang diunggah.',
    apply: 'Terapkan ke', all: 'Semua gambar', one: 'Yang ini saja', left: 'Putar kiri', right: 'Putar kanan', half: 'Putar 180°', flipH: 'Cermin kiri–kanan', flipV: 'Balik atas–bawah',
    angle: 'Sudut bebas', angleBox: 'Sudut dalam derajat', angleHint: 'Geser untuk meluruskan, atau ketik sudutnya. Angka positif memutar searah jarum jam.', undo: 'Batalkan perubahan',
    corners: 'Sudut gambar yang miring', fill: 'Tampilkan seluruh gambar', cut: 'Potong sudutnya', back: 'Warna sudut', see: 'Transparan (PNG dan WebP)', format: 'Simpan sebagai', same: 'Sama seperti aslinya',
    size: (w, h) => `Ukuran baru: ${w}×${h} px`, preview: 'Pratinjau', grid: 'Tampilkan garis bantu', quality: 'JPG dan WebP disimpan dengan kualitas tinggi (95%). Info lokasi dan kamera tidak ikut disimpan di berkas baru.',
  },
};

interface Look { cut: boolean; clear: boolean; color: string }

function draw(source: CanvasImageSource, w: number, h: number, turn: Turn, look: Look, mime: string, target?: HTMLCanvasElement): HTMLCanvasElement {
  const p = plan(w, h, turn, look.cut);
  const size = target ? p : fitOutput(p.width, p.height, mime);
  const canvas = target ?? newCanvas(size.width, size.height).canvas;
  canvas.width = size.width; canvas.height = size.height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  if (mime === 'image/jpeg' || !look.clear) { ctx.fillStyle = mime === 'image/jpeg' && look.clear ? '#ffffff' : look.color; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.scale(size.width / p.width, size.height / p.height);
  ctx.transform(...p.matrix);
  ctx.drawImage(source, 0, 0, w, h);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas;
}

export default function ImageRotate({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const batch = useImageBatch<Turn>({ initial: START, lang });
  const [scope, setScope] = useState<'all' | 'one'>('all');
  const [cut, setCut] = useState<'fill' | 'cut'>('fill');
  const [clear, setClear] = useState(true);
  const [color, setColor] = useState('#ffffff');
  const [format, setFormat] = useState<OutFormat>('same');
  const [grid, setGrid] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const item = batch.current;
  const turn = item?.settings ?? START;
  const tilted = totalAngle(turn) % 90 !== 0;
  const look: Look = { cut: cut === 'cut', clear, color };
  const type = outputType(format, item?.file.type || item?.file.name || '');

  useEffect(() => {
    if (item && canvasRef.current) draw(item.preview, item.preview.width, item.preview.height, turn, { cut: cut === 'cut', clear, color }, type.mime, canvasRef.current);
  }, [item, turn, cut, clear, color, type.mime]);

  const change = (f: (s: Turn) => Turn) => { setTyped(null); batch.update(f, scope === 'all' || !item ? 'all' : item.id); };
  const render = async (x: BatchItem<Turn>) => {
    const { mime, ext } = outputType(format, x.file.type || x.file.name);
    const d = await decodeImage(x.file, (w, h) => fitOutput(w, h, 'image/png'));
    try { return { blob: await encode(draw(d.source, d.width, d.height, x.settings, look, mime), mime), ext }; } finally { d.close(); }
  };
  const size = item && plan(item.width, item.height, turn, look.cut);
  const degrees = Math.round(normalize(totalAngle(turn)) * 100) / 100;
  const button = 'inline-flex items-center gap-2 border-2 border-border bg-muted px-3 py-2 text-sm font-bold';

  return (
    <div className="space-y-4">
      {!item && <p className="text-sm text-muted-foreground">{t.intro}</p>}
      <BatchDrop batch={batch} lang={lang} />
      {item && size && (
        <>
          <BatchStrip batch={batch} lang={lang} thumbStyle={x => ({ transform: `rotate(${totalAngle(x.settings)}deg) scaleX(${x.settings.mirror ? -1 : 1})` })} />
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
            <section className="min-w-0 space-y-2">
              <div className={`relative mx-auto w-fit max-w-full border-2 border-border ${checker}`}>
                <canvas ref={canvasRef} role="img" aria-label={`${t.preview}: ${item.file.name}`} data-testid="rotate-preview" className="block h-auto max-h-[60vh] w-auto max-w-full" />
                {grid && <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,0,80,.6)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,0,80,.6)_1px,transparent_1px)] bg-[length:12.5%_12.5%]" />}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span data-testid="rotate-size">{t.size(size.width, size.height)}</span>
                <label className="flex items-center gap-2"><input type="checkbox" checked={grid} onChange={e => setGrid(e.target.checked)} />{t.grid}</label>
              </div>
            </section>

            <div className="min-w-0 space-y-4">
              {batch.items.length > 1 && <Choice label={t.apply} value={scope} options={[['all', t.all], ['one', t.one]]} onChange={setScope} />}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={button} onClick={() => change(s => turnBy(s, -90))}><RotateCcw className="h-4 w-4" />{t.left}</button>
                <button type="button" className={button} onClick={() => change(s => turnBy(s, 90))}><RotateCw className="h-4 w-4" />{t.right}</button>
                <button type="button" className={button} onClick={() => change(s => turnBy(s, 180))}>{t.half}</button>
                <button type="button" className={button} onClick={() => change(s => flip(s, 'h'))}><FlipHorizontal className="h-4 w-4" />{t.flipH}</button>
                <button type="button" className={button} onClick={() => change(s => flip(s, 'v'))}><FlipVertical className="h-4 w-4" />{t.flipV}</button>
              </div>
              <div className="space-y-1">
                <span className="block text-xs font-bold">{t.angle}</span>
                <div className="flex items-center gap-2">
                  <input type="range" aria-label={t.angle} min={-45} max={45} step={0.5} value={turn.tilt} onChange={e => change(s => ({ ...s, tilt: Number(e.target.value) }))} className="min-w-0 flex-1 accent-accent" />
                  <input type="text" inputMode="text" aria-label={t.angleBox} value={typed ?? (lang === 'id' ? String(degrees).replace('.', ',') : String(degrees))}
                    onChange={e => { const n = Number(e.target.value.replace(',', '.')); setTyped(e.target.value); if (e.target.value.trim() && Number.isFinite(n)) batch.update(s => setAngle(s, n), scope === 'all' ? 'all' : item.id); }}
                    onBlur={() => setTyped(null)} className={`${field} !w-20 text-right`} />
                  <span className="text-sm">°</span>
                </div>
                <p className="text-xs text-muted-foreground">{t.angleHint}</p>
              </div>
              {tilted && (
                <div className="space-y-2">
                  <Choice label={t.corners} value={cut} options={[['fill', t.fill], ['cut', t.cut]]} onChange={setCut} />
                  {cut === 'fill' && (
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <label className="flex items-center gap-2"><input type="checkbox" checked={clear} onChange={e => setClear(e.target.checked)} />{t.see}</label>
                      {!clear && <label className="flex items-center gap-2"><input type="color" value={color} onChange={e => setColor(e.target.value)} className="h-8 w-10 border-2 border-border bg-background" />{t.back}</label>}
                    </div>
                  )}
                </div>
              )}
              <label className="block space-y-1 text-xs font-bold"><span>{t.format}</span>
                <select value={format} onChange={e => setFormat(e.target.value as OutFormat)} className={field}>
                  <option value="same">{t.same}</option><option value="jpg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option>
                </select>
              </label>
              <button type="button" className="text-sm underline disabled:opacity-50" disabled={batch.items.every(x => isUntouched(x.settings))} onClick={() => change(() => START)}>{t.undo}</button>
              <BatchSave batch={batch} lang={lang} suffix="-rotated" render={render} />
              <p className="text-xs text-muted-foreground">{t.quality}</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
