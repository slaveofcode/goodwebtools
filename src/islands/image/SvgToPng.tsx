import { useMemo, useState } from 'react';
import { gunzipSync } from 'fflate';
import { Button } from '@/components/ui/Button';
import { ImageDecodeError } from '@/tools/image/decode.lib';
import { newCanvas } from '@/tools/image/batch.lib';
import { parseSvgSize, rasterizeSvg, rasterSize } from '@/tools/image/svg.lib';
import { BatchDrop, BatchSave, BatchStrip, checker, Choice, field, Slider } from './BatchParts';
import { useImageBatch, type BatchItem, type Opened } from './useImageBatch';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; dropSub: string; paste: string; pastePh: string; useCode: string; notSvg: string; by: string; bys: Record<By, string>; scale: string; px: string; format: string; quality: string; back: string; backs: { clear: string; color: string }; backColor: string;
  own: (w: string, h: string) => string; result: (w: number, h: number) => string; capped: string; preview: string; fonts: string; jpg: string;
}> = {
  en: {
    intro: 'Turn SVG files into PNG, JPG or WebP pictures at any size, one or many at once. Because an SVG is drawn fresh at the size you choose, the result stays sharp. Nothing is uploaded.',
    drop: 'Drop SVG files here or click to browse', dropSub: 'One or many · .svg and .svgz', paste: 'Or paste SVG code', pastePh: '<svg …>', useCode: 'Use this code', notSvg: 'This doesn’t look like SVG code. It should contain <svg … >.',
    by: 'Size', bys: { scale: 'Scale', width: 'Width', height: 'Height' }, scale: 'Times the original', px: 'Pixels', format: 'Save as', quality: 'Quality', back: 'Background', backs: { clear: 'See-through', color: 'Colour' }, backColor: 'Background colour',
    own: (w, h) => `Size in the SVG: ${w}×${h}`, result: (w, h) => `Picture: ${w}×${h} px`, capped: 'That is more than a browser can draw, so it is limited to 8192 px on the longest side.', preview: 'Preview',
    fonts: 'Text uses the fonts on this device. Pictures and fonts that the SVG loads from the internet are left out.', jpg: 'JPG can’t be see-through, so the background becomes white.',
  },
  id: {
    intro: 'Ubah berkas SVG menjadi gambar PNG, JPG, atau WebP dengan ukuran berapa pun, satu atau banyak sekaligus. SVG digambar ulang pada ukuran yang Anda pilih sehingga hasilnya tetap tajam. Tidak ada yang diunggah.',
    drop: 'Letakkan berkas SVG di sini atau klik untuk memilih', dropSub: 'Satu atau banyak · .svg dan .svgz', paste: 'Atau tempel kode SVG', pastePh: '<svg …>', useCode: 'Pakai kode ini', notSvg: 'Ini sepertinya bukan kode SVG. Seharusnya berisi <svg … >.',
    by: 'Ukuran', bys: { scale: 'Skala', width: 'Lebar', height: 'Tinggi' }, scale: 'Kali ukuran asli', px: 'Piksel', format: 'Simpan sebagai', quality: 'Kualitas', back: 'Latar', backs: { clear: 'Transparan', color: 'Warna' }, backColor: 'Warna latar',
    own: (w, h) => `Ukuran di dalam SVG: ${w}×${h}`, result: (w, h) => `Gambar: ${w}×${h} px`, capped: 'Itu melebihi kemampuan browser, jadi dibatasi 8192 px di sisi terpanjang.', preview: 'Pratinjau',
    fonts: 'Teks memakai font yang ada di perangkat ini. Gambar dan font yang dimuat SVG dari internet tidak ikut.', jpg: 'JPG tidak bisa transparan, jadi latarnya menjadi putih.',
  },
};

type By = 'scale' | 'width' | 'height';
type Format = 'png' | 'jpg' | 'webp';
const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const;
const SCALES = [1, 2, 3, 4, 8, 16];

async function readSvg(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = new TextDecoder(bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8').decode(bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes);
  if (!/<svg\b/i.test(text)) throw new ImageDecodeError(bytes.length ? 'unsupported' : 'empty', 'not an SVG');
  return text;
}
async function openSvg(file: File): Promise<Opened> {
  const text = await readSvg(file), { width, height } = parseSvgSize(text);
  const bmp = await createImageBitmap(await rasterizeSvg(text, { type: 'image/png', scale: 720 / Math.max(width, height) }));
  const { canvas, ctx } = newCanvas(bmp.width, bmp.height);
  ctx.drawImage(bmp, 0, 0); bmp.close();
  return { preview: canvas, width, height };
}
const accepts = (f: File) => f.type === 'image/svg+xml' || /\.svgz?$/i.test(f.name);

export default function SvgToPng({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const batch = useImageBatch<null>({ initial: null, lang, open: openSvg, accepts });
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);
  const [by, setBy] = useState<By>('scale');
  const [scale, setScale] = useState('1');
  const [px, setPx] = useState('1024');
  const [format, setFormat] = useState<Format>('png');
  const [quality, setQuality] = useState(92);
  const [back, setBack] = useState<'clear' | 'color'>('clear');
  const [color, setColor] = useState('#ffffff');

  const item = batch.current;
  const number = (s: string, fallback: number) => { const n = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(n) && n > 0 ? n : fallback; };
  const wanted = by === 'scale' ? { scale: number(scale, 1) } : by === 'width' ? { width: Math.round(number(px, 1024)) || 1 } : { height: Math.round(number(px, 1024)) || 1 };
  const size = item && rasterSize(item, wanted);
  const url = useMemo(() => item?.preview.toDataURL() ?? '', [item]);
  const render = async (x: BatchItem<null>) => ({
    blob: await rasterizeSvg(await readSvg(x.file), { type: MIME[format], ...wanted, quality: format === 'png' ? undefined : quality / 100, background: back === 'color' ? color : undefined }),
    ext: format,
  });
  const n = (v: number) => v.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: 2, useGrouping: false });

  return (
    <div className="space-y-4">
      {!item && <p className="text-sm text-muted-foreground">{t.intro}</p>}
      <BatchDrop batch={batch} lang={lang} accept="image/svg+xml,.svg,.svgz" title={t.drop} sub={t.dropSub} />
      {!item && (
        <div className="space-y-2">
          <label className="block space-y-1 text-sm font-bold"><span>{t.paste}</span>
            <textarea value={code} onChange={e => { setCode(e.target.value); setBad(false); }} placeholder={t.pastePh} spellCheck={false} className="h-28 w-full border-2 border-border bg-background p-2 font-mono text-xs font-normal" />
          </label>
          {bad && <p role="alert" className="text-sm font-bold">{t.notSvg}</p>}
          <Button variant="secondary" disabled={!code.trim()} onClick={() => { if (/<svg\b/i.test(code)) void batch.add([new File([code], 'image.svg', { type: 'image/svg+xml' })]); else setBad(true); }}>{t.useCode}</Button>
        </div>
      )}
      {item && size && (
        <>
          <BatchStrip batch={batch} lang={lang} accept="image/svg+xml,.svg,.svgz" />
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
            <section className="min-w-0 space-y-2">
              <div className={`mx-auto w-fit max-w-full border-2 border-border ${back === 'clear' && format !== 'jpg' ? checker : ''}`} style={back === 'color' ? { background: color } : format === 'jpg' ? { background: '#fff' } : undefined}>
                <img src={url} alt={`${t.preview}: ${item.file.name}`} className="block max-h-[55vh] max-w-full" />
              </div>
              <p className="text-xs text-muted-foreground">{t.own(n(item.width), n(item.height))} · <strong data-testid="svgpng-size">{t.result(size.width, size.height)}</strong></p>
              {size.capped && <p role="status" className="text-xs font-bold">{t.capped}</p>}
              <p className="text-xs text-muted-foreground">{t.fonts}</p>
            </section>
            <div className="min-w-0 space-y-4">
              <Choice label={t.by} value={by} options={[['scale', t.bys.scale], ['width', t.bys.width], ['height', t.bys.height]]} onChange={setBy} />
              {by === 'scale' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">{SCALES.map(v => <button key={v} type="button" aria-pressed={number(scale, 1) === v} onClick={() => setScale(String(v))} className={`border-2 border-border px-2 py-1 text-sm font-bold ${number(scale, 1) === v ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}>{v}×</button>)}</div>
                  <label className="block space-y-1 text-xs font-bold"><span>{t.scale}</span><input type="text" inputMode="decimal" value={scale} onChange={e => setScale(e.target.value)} className={field} /></label>
                </div>
              ) : <label className="block space-y-1 text-xs font-bold"><span>{t.px}</span><input type="text" inputMode="numeric" value={px} onChange={e => setPx(e.target.value)} className={field} /></label>}
              <Choice label={t.format} value={format} options={[['png', 'PNG'], ['jpg', 'JPG'], ['webp', 'WebP']]} onChange={setFormat} />
              {format !== 'png' && <Slider label={t.quality} value={quality} min={10} max={100} unit="%" onChange={setQuality} />}
              <Choice label={t.back} value={back} options={[['clear', t.backs.clear], ['color', t.backs.color]]} onChange={setBack} />
              {back === 'color' ? <label className="flex items-center gap-2 text-sm"><input type="color" value={color} onChange={e => setColor(e.target.value)} className="h-8 w-10 border-2 border-border bg-background" />{t.backColor}</label>
                : format === 'jpg' && <p className="text-xs text-muted-foreground">{t.jpg}</p>}
              <BatchSave batch={batch} lang={lang} suffix="" render={render} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
