import { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { DecimalInput } from '@/islands/calculators/DecimalInput';
import { Segmented } from '@/components/ui/Segmented';
import { fitInto, nearestCommon, parseRatio, scaleTo, screen, simplify, type Ratio } from '@/tools/dev/aspect-ratio.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    mode: 'Calculate', resize: 'Ratio & resize', ppi: 'Screen PPI', width: 'Width', height: 'Height', swap: 'Swap width and height', size: 'Original size', ratio: 'Aspect ratio', near: (n: string) => `close to ${n}`, same: (n: string) => `known as ${n}`,
    empty: 'Enter a width and height above zero.', newSize: 'New size, same shape', newHint: 'Change one side and the other follows.', whole: (w: string, h: string) => `In whole pixels: ${w} × ${h}`,
    want: 'Size for a ratio', wantHint: 'Pick a ratio or type your own, such as 4:5 or 2.35:1.', own: 'Ratio', badRatio: 'Type a ratio such as 16:9.', use: 'Use as original size',
    fit: 'Fit into another frame', frameW: 'Frame width', frameH: 'Frame height', whole2: 'Whole picture', bars: (x: string, side: 'x' | 'y') => `with bars of ${x} px ${side === 'x' ? 'left and right' : 'above and below'}`, noBars: 'fits exactly, no bars', fill: 'Filling the frame', lost: (p: string) => `${p}% of the picture is cut off`, noLoss: 'nothing is cut off',
    device: 'Screens', diagonal: 'Diagonal', density: 'Pixel density', pitch: 'Dot pitch', physical: 'Screen size', mp: 'Pixels in total', million: 'million', sharp: 'Looks sharp from', sharpHint: 'From this distance, people with normal sight (20/20) can no longer see single pixels. This is a rule of thumb.',
    mine: 'Fill in my screen', mineHint: 'A browser knows the number of pixels, but not the size in inches. Enter the diagonal yourself. Zoom and display scaling can make the number of pixels differ.',
    screens: [['Laptop 14″ Full HD', 1920, 1080, 14], ['Monitor 24″ Full HD', 1920, 1080, 24], ['Monitor 27″ QHD', 2560, 1440, 27], ['Monitor 27″ 4K', 3840, 2160, 27], ['TV 55″ 4K', 3840, 2160, 55], ['Phone 6.5″ HD+', 1600, 720, 6.5]] as [string, number, number, number][],
    ratios: { '16:9': 'YouTube, TV', '9:16': 'Reels, TikTok, Shorts', '1:1': 'square post', '4:5': 'portrait post', '4:3': 'old TV, slides', '3:2': 'photo, 4×6 inch print', '21:9': 'ultrawide' } as Record<string, string>,
  },
  id: {
    mode: 'Hitung', resize: 'Rasio & ubah ukuran', ppi: 'PPI layar', width: 'Lebar', height: 'Tinggi', swap: 'Tukar lebar dan tinggi', size: 'Ukuran asli', ratio: 'Rasio aspek', near: (n: string) => `mendekati ${n}`, same: (n: string) => `dikenal sebagai ${n}`,
    empty: 'Isi lebar dan tinggi di atas nol.', newSize: 'Ukuran baru, bentuk sama', newHint: 'Ubah satu sisi dan sisi lainnya mengikuti.', whole: (w: string, h: string) => `Dalam piksel bulat: ${w} × ${h}`,
    want: 'Ukuran untuk sebuah rasio', wantHint: 'Pilih rasio atau ketik sendiri, misalnya 4:5 atau 2,35:1.', own: 'Rasio', badRatio: 'Ketik rasio seperti 16:9.', use: 'Pakai sebagai ukuran asli',
    fit: 'Masukkan ke bingkai lain', frameW: 'Lebar bingkai', frameH: 'Tinggi bingkai', whole2: 'Gambar utuh', bars: (x: string, side: 'x' | 'y') => `dengan bilah ${x} px di ${side === 'x' ? 'kiri dan kanan' : 'atas dan bawah'}`, noBars: 'pas, tanpa bilah', fill: 'Memenuhi bingkai', lost: (p: string) => `${p}% gambar terpotong`, noLoss: 'tidak ada yang terpotong',
    device: 'Layar', diagonal: 'Diagonal', density: 'Kerapatan piksel', pitch: 'Jarak antarpiksel', physical: 'Ukuran layar', mp: 'Total piksel', million: 'juta', sharp: 'Terlihat tajam dari', sharpHint: 'Dari jarak ini, orang dengan penglihatan normal (20/20) tidak lagi melihat piksel satu per satu. Ini hanya patokan kasar.',
    mine: 'Isi dengan layar saya', mineHint: 'Browser tahu jumlah pikselnya, tetapi tidak tahu ukurannya dalam inci. Isi diagonalnya sendiri. Zoom dan skala tampilan bisa membuat jumlah piksel berbeda.',
    screens: [['Laptop 14″ Full HD', 1920, 1080, 14], ['Monitor 24″ Full HD', 1920, 1080, 24], ['Monitor 27″ QHD', 2560, 1440, 27], ['Monitor 27″ 4K', 3840, 2160, 27], ['TV 55″ 4K', 3840, 2160, 55], ['HP 6,5″ HD+', 1600, 720, 6.5]] as [string, number, number, number][],
    ratios: { '16:9': 'YouTube, TV', '9:16': 'Reels, TikTok, Shorts', '1:1': 'postingan persegi', '4:5': 'postingan potret', '4:3': 'TV lama, presentasi', '3:2': 'foto, cetak 4R', '21:9': 'ultrawide' } as Record<string, string>,
  },
};

export default function AspectRatioCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [mode, setMode] = useState<'resize' | 'ppi'>('resize');
  const [w, setW] = useState(1920);
  const [h, setH] = useState(1080);
  const [side, setSide] = useState<{ width: number } | { height: number }>({ width: 1280 });
  const [frame, setFrame] = useState({ width: 1080, height: 1920 });
  const [ratioText, setRatioText] = useState('4:5');
  const [ratioW, setRatioW] = useState(1080);
  const [inches, setInches] = useState(24);

  const nf = (n: number, d = 2) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: d });
  const ratio = simplify(w, h);
  const common = ratio && nearestCommon(w / h);
  const scaled = ratio && scaleTo([w, h], side);
  const wanted = parseRatio(ratioText);
  const wantedSize = wanted && ratioW > 0 ? scaleTo(wanted, { width: ratioW }) : null;
  const fit = ratio && frame.width > 0 && frame.height > 0 ? fitInto(w / h, frame.width, frame.height) : null;
  const s = screen(w, h, inches);
  const shape = (r: Ratio) => { const k = 96 / Math.max(r[0], r[1]); return { width: Math.max(2, r[0] * k), height: Math.max(2, r[1] * k) }; };
  const h2 = 'text-sm font-black uppercase tracking-wide';
  const chip = 'border-2 border-border bg-muted px-2 py-1 text-left text-sm font-bold';

  const fields = (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1"><DecimalInput label={t.width} value={w} onChange={setW} lang={lang} suffix="px" /></div>
      <button type="button" aria-label={t.swap} title={t.swap} onClick={() => { setW(h); setH(w); }} className="border-2 border-border bg-muted p-2"><ArrowLeftRight className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1"><DecimalInput label={t.height} value={h} onChange={setH} lang={lang} suffix="px" /></div>
    </div>
  );

  return (
    <div className="space-y-5">
      <Segmented label={t.mode} value={mode} onChange={setMode} options={[{ value: 'resize', label: t.resize }, { value: 'ppi', label: t.ppi }]} />

      {mode === 'resize' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            <h2 className={h2}>{t.size}</h2>
            {fields}
            {ratio ? (
              <div className="flex min-h-[8rem] items-center gap-4 border-2 border-border bg-muted p-4">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center"><div aria-hidden="true" className="border-2 border-border bg-accent" style={shape(ratio)} /></div>
                <div className="min-w-0"><p className="text-sm font-semibold">{t.ratio}</p>
                  <p data-testid="ratio" className="break-words text-3xl font-black">{nf(ratio[0])}:{nf(ratio[1])}</p>
                  <p className="text-sm">{nf(w / h, 4)}:1{common && common.name !== `${ratio[0]}:${ratio[1]}` ? `, ${common.exact ? t.same(common.name) : t.near(common.name)}` : ''}</p></div>
              </div>
            ) : <p className="text-sm font-semibold">{t.empty}</p>}
          </section>

          <section className="space-y-3">
            <h2 className={h2}>{t.newSize}</h2>
            <div className="grid grid-cols-2 gap-3">
              <DecimalInput label={`${t.newSize}: ${t.width}`} hideLabel value={scaled ? +scaled.width.toFixed(2) : 0} onChange={n => setSide({ width: n })} lang={lang} suffix="px" testId="new-width" />
              <DecimalInput label={`${t.newSize}: ${t.height}`} hideLabel value={scaled ? +scaled.height.toFixed(2) : 0} onChange={n => setSide({ height: n })} lang={lang} suffix="px" testId="new-height" />
            </div>
            <p className="text-sm">{scaled && (scaled.width % 1 || scaled.height % 1) ? t.whole(nf(Math.round(scaled.width)), nf(Math.round(scaled.height))) : t.newHint}</p>
          </section>

          <section className="space-y-3">
            <h2 className={h2}>{t.want}</h2>
            <p className="text-sm">{t.wantHint}</p>
            <div className="flex flex-wrap gap-1">{Object.entries(t.ratios).map(([r, use]) => <button key={r} type="button" aria-pressed={ratioText === r} onClick={() => setRatioText(r)} className={`${chip} ${ratioText === r ? '!bg-accent text-accent-foreground' : ''}`}>{r}<span className="block text-xs font-normal">{use}</span></button>)}</div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-sm"><span className="block font-semibold">{t.own}</span><input value={ratioText} onChange={e => setRatioText(e.target.value)} className="w-full border-2 border-border bg-muted p-2 text-sm" /></label>
              <DecimalInput label={`${t.width} (${t.own.toLowerCase()})`} value={ratioW} onChange={setRatioW} lang={lang} suffix="px" />
            </div>
            {!wanted ? <p className="text-sm font-semibold">{t.badRatio}</p> : wantedSize && (
              <p data-testid="wanted" className="flex flex-wrap items-center gap-3"><b className="text-xl">{nf(wantedSize.width)} × {nf(wantedSize.height)} px</b>
                <button type="button" className="text-sm font-bold underline" onClick={() => { setW(Math.round(wantedSize.width)); setH(Math.round(wantedSize.height)); }}>{t.use}</button></p>
            )}
          </section>

          <section className="space-y-3">
            <h2 className={h2}>{t.fit}</h2>
            <div className="grid grid-cols-2 gap-3">
              <DecimalInput label={t.frameW} value={frame.width} onChange={n => setFrame(f => ({ ...f, width: n }))} lang={lang} suffix="px" />
              <DecimalInput label={t.frameH} value={frame.height} onChange={n => setFrame(f => ({ ...f, height: n }))} lang={lang} suffix="px" />
            </div>
            {fit && (
              <dl data-testid="fit" className="space-y-2 text-sm">
                <div><dt className="font-semibold">{t.whole2}</dt><dd><b className="text-lg">{nf(fit.fit.width)} × {nf(fit.fit.height)}</b>, {fit.barX > 0 ? t.bars(nf(fit.barX), 'x') : fit.barY > 0 ? t.bars(nf(fit.barY), 'y') : t.noBars}</dd></div>
                <div><dt className="font-semibold">{t.fill}</dt><dd><b className="text-lg">{nf(fit.fill.width)} × {nf(fit.fill.height)}</b>, {fit.lost > 0 ? t.lost(nf(fit.lost, 1)) : t.noLoss}</dd></div>
              </dl>
            )}
          </section>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            {fields}
            <div className="max-w-xs"><DecimalInput label={t.diagonal} value={inches} onChange={setInches} lang={lang} suffix={lang === 'id' ? 'inci' : 'inch'} /></div>
            <h2 className={h2}>{t.device}</h2>
            <div className="flex flex-wrap gap-1">{t.screens.map(([name, a, b, d]) => <button key={name} type="button" onClick={() => { setW(a); setH(b); setInches(d); }} className={chip}>{name}</button>)}</div>
            <button type="button" className="text-sm font-bold underline" onClick={() => { const k = window.devicePixelRatio || 1; setW(Math.round(window.screen.width * k)); setH(Math.round(window.screen.height * k)); }}>{t.mine}</button>
            <p className="text-xs text-muted-foreground">{t.mineHint}</p>
          </section>
          <section className="space-y-3">
            {s ? (
              <>
                <div className="border-2 border-border bg-muted p-4"><p className="text-sm font-semibold">{t.density}</p><p data-testid="ppi" className="text-3xl font-black">{nf(s.ppi, 1)} PPI</p></div>
                <dl className="divide-y divide-border/30 border-2 border-border text-sm">
                  {[[t.physical, `${nf(s.widthCm, 1)} × ${nf(s.heightCm, 1)} cm`], [t.pitch, `${nf(s.pitchMm, 3)} mm`], [t.mp, `${nf(s.megapixels)} ${t.million}`], [t.sharp, `${nf(s.sharpCm, 0)} cm`]].map(([k, v]) => <div key={k} className="flex justify-between gap-3 px-3 py-2"><dt>{k}</dt><dd className="text-right font-bold">{v}</dd></div>)}
                </dl>
                <p className="text-xs text-muted-foreground">{t.sharpHint}</p>
              </>
            ) : <p className="text-sm font-semibold">{t.empty}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
