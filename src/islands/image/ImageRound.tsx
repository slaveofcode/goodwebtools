import { useEffect, useRef, useState } from 'react';
import { decodeImage } from '@/tools/image/decode.lib';
import { encode, fitOutput, newCanvas, outputType } from '@/tools/image/batch.lib';
import { CENTER, drawRound, frameOf, MAX_ZOOM, moved, outputSize, type Place, type RoundStyle, type Shape } from '@/tools/image/image-round.lib';
import { BatchDrop, BatchSave, BatchStrip, checker, Choice, field, Slider } from './BatchParts';
import { useImageBatch, type BatchItem } from './useImageBatch';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; shape: string; shapes: Record<Shape, string>; radius: string; zoom: string; across: string; down: string; drag: string; center: string;
  border: string; borderColor: string; back: string; backs: { clear: string; color: string }; backColor: string; size: string; own: string; format: string; jpg: string; result: (w: number, h: number) => string; preview: string; batch: string;
}> = {
  en: {
    intro: 'Cut a photo into a circle or give it rounded corners, with a see-through background and a border if you like. For profile pictures, logos and slides. Nothing is uploaded.',
    shape: 'Shape', shapes: { circle: 'Circle', square: 'Rounded square', rounded: 'Rounded corners', oval: 'Oval' }, radius: 'Corner roundness', zoom: 'Zoom', across: 'Left–right', down: 'Up–down',
    drag: 'Drag the picture to choose what is inside.', center: 'Back to the middle', border: 'Border', borderColor: 'Border colour', back: 'Background', backs: { clear: 'See-through', color: 'Colour' }, backColor: 'Background colour',
    size: 'Size', own: 'Original size', format: 'Save as', jpg: 'JPG can’t be see-through, so the outside becomes white.', result: (w, h) => `Result: ${w}×${h} px`, preview: 'Preview', batch: 'Shape, border and size apply to all pictures. Zoom and position are set for each picture.',
  },
  id: {
    intro: 'Potong foto menjadi bulat atau buat sudutnya membulat, dengan latar transparan dan bingkai bila perlu. Cocok untuk foto profil, logo, dan presentasi. Tidak ada yang diunggah.',
    shape: 'Bentuk', shapes: { circle: 'Lingkaran', square: 'Kotak membulat', rounded: 'Sudut membulat', oval: 'Oval' }, radius: 'Kelengkungan sudut', zoom: 'Zoom', across: 'Kiri–kanan', down: 'Atas–bawah',
    drag: 'Geser gambarnya untuk memilih bagian yang masuk.', center: 'Kembali ke tengah', border: 'Bingkai', borderColor: 'Warna bingkai', back: 'Latar', backs: { clear: 'Transparan', color: 'Warna' }, backColor: 'Warna latar',
    size: 'Ukuran', own: 'Ukuran asli', format: 'Simpan sebagai', jpg: 'JPG tidak bisa transparan, jadi bagian luarnya menjadi putih.', result: (w, h) => `Hasil: ${w}×${h} px`, preview: 'Pratinjau', batch: 'Bentuk, bingkai, dan ukuran berlaku untuk semua gambar. Zoom dan posisi diatur per gambar.',
  },
};

const SHAPES: Shape[] = ['circle', 'square', 'rounded', 'oval'];
const SIZES = [0, 128, 256, 400, 512, 800, 1080, 2048];

export default function ImageRound({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const batch = useImageBatch<Place>({ initial: CENTER, lang });
  const [style, setStyle] = useState<RoundStyle>({ shape: 'circle', radius: 20, border: 0, borderColor: '#ffffff', background: null });
  const [backColor, setBackColor] = useState('#ffffff');
  const [longest, setLongest] = useState(0);
  const [format, setFormat] = useState<'png' | 'webp' | 'jpg'>('png');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; place: Place } | null>(null);

  const item = batch.current, place = item?.settings ?? CENTER;
  const set = (patch: Partial<RoundStyle>) => setStyle(s => ({ ...s, ...patch }));
  const shown: RoundStyle = { ...style, background: style.background ?? (format === 'jpg' ? '#ffffff' : null) };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!item || !canvas) return;
    const f = frameOf(item.preview.width, item.preview.height, style.shape, place), k = 720 / Math.max(f.w, f.h);
    canvas.width = Math.max(1, Math.round(f.w * k)); canvas.height = Math.max(1, Math.round(f.h * k));
    drawRound(canvas, item.preview, f, { ...style, background: style.background ?? (format === 'jpg' ? '#ffffff' : null) });
  }, [item, place, style, format]);

  const move = (p: Partial<Place>) => { if (item) batch.update(s => ({ ...s, ...p }), item.id); };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || !item) return;
    const f = frameOf(item.width, item.height, style.shape, d.place), k = f.w / e.currentTarget.getBoundingClientRect().width;
    move(moved(item.width, item.height, style.shape, d.place, (e.clientX - d.x) * k, (e.clientY - d.y) * k));
  };

  const render = async (x: BatchItem<Place>) => {
    const { mime, ext } = outputType(format, '');
    const d = await decodeImage(x.file, (w, h) => fitOutput(w, h, 'image/png'));
    try {
      const f = frameOf(d.width, d.height, style.shape, x.settings), want = outputSize(f, longest), size = fitOutput(want.width, want.height, mime);
      const { canvas } = newCanvas(size.width, size.height);
      drawRound(canvas, d.source, f, shown);
      return { blob: await encode(canvas, mime), ext };
    } finally { d.close(); }
  };

  const frame = item && frameOf(item.width, item.height, style.shape, place);
  const size = frame && outputSize(frame, longest);
  const room = item && frame && { x: item.width - frame.w > 0.5, y: item.height - frame.h > 0.5 };

  return (
    <div className="space-y-4">
      {!item && <p className="text-sm text-muted-foreground">{t.intro}</p>}
      <BatchDrop batch={batch} lang={lang} />
      {item && size && room && (
        <>
          <BatchStrip batch={batch} lang={lang} />
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
            <section className="min-w-0 space-y-2">
              <canvas ref={canvasRef} role="img" aria-label={`${t.preview}: ${item.file.name}`} data-testid="round-preview"
                onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY, place }; e.currentTarget.setPointerCapture(e.pointerId); }}
                onPointerMove={onMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
                className={`mx-auto block h-auto max-h-[60vh] w-auto max-w-full border-2 border-border ${checker} ${room.x || room.y ? 'cursor-move touch-none' : ''}`} />
              <p className="text-xs text-muted-foreground"><span data-testid="round-size">{t.result(size.width, size.height)}</span>{(room.x || room.y) && ` · ${t.drag}`}</p>
              {batch.items.length > 1 && <p className="text-xs text-muted-foreground">{t.batch}</p>}
            </section>
            <div className="min-w-0 space-y-4">
              <Choice label={t.shape} value={style.shape} options={SHAPES.map(s => [s, t.shapes[s]])} onChange={shape => set({ shape })} />
              {(style.shape === 'rounded' || style.shape === 'square') && <Slider label={t.radius} value={style.radius} min={0} max={100} unit="%" onChange={radius => set({ radius })} />}
              <Slider label={t.zoom} value={place.zoom} min={1} max={MAX_ZOOM} step={0.05} unit="×" onChange={zoom => move({ zoom })} />
              {room.x && <Slider label={t.across} value={Math.round(place.x * 100)} min={0} max={100} unit="%" onChange={v => move({ x: v / 100 })} />}
              {room.y && <Slider label={t.down} value={Math.round(place.y * 100)} min={0} max={100} unit="%" onChange={v => move({ y: v / 100 })} />}
              <button type="button" className="text-sm underline" onClick={() => move(CENTER)}>{t.center}</button>
              <Slider label={t.border} value={style.border} min={0} max={20} step={0.5} unit="%" onChange={border => set({ border })} />
              {style.border > 0 && <label className="flex items-center gap-2 text-sm"><input type="color" value={style.borderColor} onChange={e => set({ borderColor: e.target.value })} className="h-8 w-10 border-2 border-border bg-background" />{t.borderColor}</label>}
              <Choice label={t.back} value={style.background ? 'color' : 'clear'} options={[['clear', t.backs.clear], ['color', t.backs.color]]} onChange={v => set({ background: v === 'color' ? backColor : null })} />
              {style.background && <label className="flex items-center gap-2 text-sm"><input type="color" value={backColor} onChange={e => { setBackColor(e.target.value); set({ background: e.target.value }); }} className="h-8 w-10 border-2 border-border bg-background" />{t.backColor}</label>}
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-bold"><span>{t.size}</span>
                  <select value={longest} onChange={e => setLongest(Number(e.target.value))} className={field}>{SIZES.map(v => <option key={v} value={v}>{v ? `${v} px` : t.own}</option>)}</select>
                </label>
                <label className="block space-y-1 text-xs font-bold"><span>{t.format}</span>
                  <select value={format} onChange={e => setFormat(e.target.value as typeof format)} className={field}><option value="png">PNG</option><option value="webp">WebP</option><option value="jpg">JPG</option></select>
                </label>
              </div>
              {format === 'jpg' && !style.background && <p className="text-xs text-muted-foreground">{t.jpg}</p>}
              <BatchSave batch={batch} lang={lang} suffix="-round" render={render} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
