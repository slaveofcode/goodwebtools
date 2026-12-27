import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DecimalInput } from '@/islands/calculators/DecimalInput';
import { Segmented } from '@/components/ui/Segmented';
import { useStored } from '@/hooks/useStored';
import { angleAt, ASSUMED, cssPerMm, deviceFromDiagonal, inchText, LIMITS, REFERENCES, ticks, type Reference } from '@/tools/testers/ruler.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    show: 'Show', ruler: 'Ruler', protractor: 'Protractor', direction: 'Direction', across: 'Across', down: 'Down', marker: 'Marker', drag: 'Drag the marker to the end of the object.', from: 'from zero',
    not: 'Not calibrated yet. The size on your screen is only a guess, so set it below before you measure.', ok: 'Calibrated for this screen.', redo: 'Forget the calibration', zoomed: 'The page is zoomed in with your fingers. Zoom out again, or the measurements are wrong.',
    cal: 'Calibrate the screen', step1: 'Pick something you have at hand.', step2: 'Hold it flat against the screen and move the slider until the shape has exactly the same size.', step3: 'Done? Save it.', with: 'Compare with', refs: { card: 'Bank card or KTP', rp1000: 'Rp1,000 coin (2016)', rp500: 'Rp500 coin (2016)', euro1: '1 euro coin', quarter: 'US quarter' } as Record<Reference, string>,
    size: 'Size of the shape', smaller: 'A little smaller', larger: 'A little larger', save: 'Save calibration', diag: 'Or enter the diagonal of the screen', diagonal: 'Diagonal', use: 'Use this diagonal',
    angle: 'Angle', other: 'The other side', angleHint: 'Put the corner of the object on the centre point and one side along the base line. Then drag the arm to the other side.', arm: 'Angle of the arm',
    note: 'With a good calibration, expect an error of about half a millimetre to one millimetre. Calibrate again for another screen. Do not press hard on the screen, and do not use this where exact measurements matter.',
  },
  id: {
    show: 'Tampilkan', ruler: 'Penggaris', protractor: 'Busur derajat', direction: 'Arah', across: 'Mendatar', down: 'Tegak', marker: 'Penanda', drag: 'Geser penanda ke ujung benda.', from: 'dari nol',
    not: 'Belum dikalibrasi. Ukuran di layar Anda baru perkiraan, jadi atur dulu di bawah sebelum mengukur.', ok: 'Sudah dikalibrasi untuk layar ini.', redo: 'Hapus kalibrasi', zoomed: 'Halaman sedang diperbesar dengan jari. Kembalikan ke ukuran semula, jika tidak hasil ukurnya salah.',
    cal: 'Kalibrasi layar', step1: 'Pilih benda yang ada di dekat Anda.', step2: 'Tempelkan rata ke layar dan geser slider sampai bentuknya persis sama besar.', step3: 'Sudah pas? Simpan.', with: 'Bandingkan dengan', refs: { card: 'Kartu ATM atau KTP', rp1000: 'Koin Rp1.000 (2016)', rp500: 'Koin Rp500 (2016)', euro1: 'Koin 1 euro', quarter: 'Koin quarter AS' } as Record<Reference, string>,
    size: 'Ukuran bentuk', smaller: 'Sedikit lebih kecil', larger: 'Sedikit lebih besar', save: 'Simpan kalibrasi', diag: 'Atau isi diagonal layar', diagonal: 'Diagonal', use: 'Pakai diagonal ini',
    angle: 'Sudut', other: 'Sisi lainnya', angleHint: 'Letakkan sudut benda di titik pusat dan satu sisinya di garis dasar. Lalu geser lengan ke sisi yang lain.', arm: 'Sudut lengan',
    note: 'Dengan kalibrasi yang baik, selisihnya sekitar setengah sampai satu milimeter. Kalibrasi lagi untuk layar lain. Jangan menekan layar terlalu keras, dan jangan pakai ini untuk ukuran yang harus tepat.',
  },
};

const isScale = (v: unknown): v is number | null => v === null || (typeof v === 'number' && v > 0.5 && v < 200);
/** Space before zero, so that the first line can be seen. */
const PAD = 10;

export default function OnlineRuler({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [saved, setSaved] = useStored<number | null>('gwt:ruler-scale', null, isScale);
  const [ratio, setRatio] = useState(1);
  const [pinched, setPinched] = useState(false);
  const [view, setView] = useState<'ruler' | 'protractor'>('ruler');
  const [vertical, setVertical] = useState(false);
  const [width, setWidth] = useState(343);
  const [mark, setMark] = useState(50); // mm
  const [angle, setAngle] = useState(60);
  const [ref, setRef] = useState<Reference>('card');
  const [draft, setDraft] = useState<number | null>(null);
  const [inches, setInches] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const read = () => { setRatio(window.devicePixelRatio || 1); setPinched(Math.abs((window.visualViewport?.scale ?? 1) - 1) > 0.02); setWidth(box.current?.clientWidth ?? 343); };
    read();
    const watch = new ResizeObserver(read);
    if (box.current) watch.observe(box.current);
    addEventListener('resize', read);
    window.visualViewport?.addEventListener('resize', read);
    return () => { watch.disconnect(); removeEventListener('resize', read); window.visualViewport?.removeEventListener('resize', read); };
  }, []);

  const perMm = saved === null ? ASSUMED : cssPerMm(saved, ratio);
  const trial = draft ?? Math.min(LIMITS.max, Math.max(LIMITS.min, perMm));
  const length = vertical ? 1000 : width;
  const span = length - PAD * 2;
  const max = span / perMm;
  const at = Math.min(mark, max);
  const nf = (n: number, d = 1) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

  const dragMark = useCallback((e: RPointerEvent<SVGSVGElement>) => {
    if (e.type === 'pointerdown') { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } } else if (!e.buttons) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (vertical ? e.clientY - r.top : e.clientX - r.left) - PAD;
    setMark(Math.max(0, Math.min(max, px / perMm)));
  }, [vertical, max, perMm]);

  const h2 = 'text-sm font-black uppercase tracking-wide';
  const thick = 130;
  const line = (unit: 'cm' | 'in') => ticks(span, perMm, unit).map((k, i) => {
    const long = 14 + k.size * 12, near = unit === 'cm' ? 0 : thick, far = unit === 'cm' ? long : thick - long, text = unit === 'cm' ? 52 : thick - 44, p = PAD + k.at;
    return (
      <g key={`${unit}${i}`}>
        <line {...(vertical ? { y1: p, y2: p, x1: near, x2: far } : { x1: p, x2: p, y1: near, y2: far })} stroke="currentColor" strokeWidth={k.size === 2 ? 1.5 : 1} />
        {k.label && <text {...(vertical ? { x: text - 4, y: p + 5, textAnchor: 'middle' as const } : { x: p, y: text, textAnchor: i ? 'middle' as const : 'start' as const })} fontSize="14" fontWeight="700" fill="currentColor">{k.label}</text>}
      </g>
    );
  });

  const radius = Math.max(60, Math.min(width / 2 - 12, 260));
  const cx = width / 2, cy = radius + 12;
  const dragArm = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.type === 'pointerdown') { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* gone */ } } else if (!e.buttons) return;
    const r = e.currentTarget.getBoundingClientRect();
    setAngle(Math.round(angleAt(cx, cy, e.clientX - r.left, e.clientY - r.top) * 2) / 2);
  };
  const spot = (deg: number, r: number) => { const a = (deg * Math.PI) / 180; return [cx + Math.cos(a) * r, cy - Math.sin(a) * r] as const; };
  const shape = REFERENCES[ref];
  // A phone held upright is narrower than a bank card is long, so the card stands up there.
  const [shapeW, shapeH] = width < 500 ? [shape.height, shape.width] : [shape.width, shape.height];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <Segmented label={t.show} value={view} onChange={setView} options={[{ value: 'ruler', label: t.ruler }, { value: 'protractor', label: t.protractor }]} />
        {view === 'ruler' && <Segmented label={t.direction} value={vertical ? 'down' : 'across'} onChange={v => setVertical(v === 'down')} options={[{ value: 'across', label: t.across }, { value: 'down', label: t.down }]} />}
      </div>
      {view === 'ruler' && <p data-testid="status" className={`border-2 border-border p-2 text-sm font-semibold ${saved === null ? 'bg-amber-300 text-black' : 'bg-muted'}`}>{saved === null ? t.not : t.ok}{saved !== null && <button type="button" className="ml-3 underline" onClick={() => { setSaved(null); setDraft(null); }}>{t.redo}</button>}</p>}
      {pinched && <p role="alert" className="text-sm font-bold text-red-700 dark:text-red-400">{t.zoomed}</p>}

      <div ref={box} className="w-full">
        {view === 'ruler' ? (
          <svg data-testid="ruler" data-per-mm={perMm.toFixed(4)} role="img" aria-label={t.ruler} width={vertical ? thick : width} height={vertical ? length : thick} onPointerDown={dragMark} onPointerMove={dragMark}
            className={`block cursor-ew-resize select-none bg-yellow-100 text-black outline outline-2 outline-border ${vertical ? 'touch-pan-x cursor-ns-resize' : 'touch-pan-y'}`}>
            {line('cm')}{line('in')}
            <text {...(vertical ? { x: 48, y: 36 } : { x: 28, y: 69 })} fontSize="11" fill="currentColor">cm / in</text>
            <line {...(vertical ? { y1: PAD + at * perMm, y2: PAD + at * perMm, x1: 0, x2: thick } : { x1: PAD + at * perMm, x2: PAD + at * perMm, y1: 0, y2: thick })} stroke="#7c3aed" strokeWidth="2" />
            <circle {...(vertical ? { cy: PAD + at * perMm, cx: thick / 2 } : { cx: PAD + at * perMm, cy: thick / 2 })} r="11" fill="#7c3aed" />
          </svg>
        ) : (
          <svg data-testid="protractor" role="img" aria-label={t.protractor} width={width} height={cy + 14} onPointerDown={dragArm} onPointerMove={dragArm} className="block touch-none select-none text-foreground">
            <path d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy} Z`} fill="none" stroke="currentColor" strokeWidth="2" />
            {Array.from({ length: 181 }, (_, d) => {
              if (radius < 200 && d % 2) return null;
              const [x1, y1] = spot(d, radius), [x2, y2] = spot(d, radius - (d % 10 === 0 ? 16 : d % 5 === 0 ? 11 : 6)), [x3, y3] = spot(d, radius - 28);
              return <g key={d}><line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" />{d % (radius < 200 ? 20 : 10) === 0 && d > 0 && d < 180 && <text x={x3} y={y3 + 4} textAnchor="middle" fontSize="11" fill="currentColor">{d}</text>}</g>;
            })}
            <line x1={cx} y1={cy} x2={cx + radius} y2={cy} stroke="#7c3aed" strokeWidth="3" />
            <line x1={cx} y1={cy} x2={spot(angle, radius)[0]} y2={spot(angle, radius)[1]} stroke="#7c3aed" strokeWidth="3" />
            <path d={`M ${cx + 36} ${cy} A 36 36 0 0 0 ${spot(angle, 36).join(' ')}`} fill="none" stroke="#7c3aed" strokeWidth="2" />
            <circle cx={spot(angle, radius - 44)[0]} cy={spot(angle, radius - 44)[1]} r="12" fill="#7c3aed" />
            <circle cx={cx} cy={cy} r="4" fill="#7c3aed" />
          </svg>
        )}
      </div>

      {view === 'ruler' ? (
        <section className="space-y-2">
          <p data-testid="reading"><b className="text-3xl font-black">{nf(at / 10, 2)} cm</b> <span className="text-lg font-bold">= {inchText(at)} inch</span> <span className="text-sm">{t.from}</span></p>
          <label className="block space-y-1 text-sm"><span className="font-semibold">{t.marker}</span><input type="range" min={0} max={max} step={0.5} value={at} onChange={e => setMark(+e.target.value)} aria-valuetext={`${nf(at / 10, 2)} cm`} className="w-full accent-accent" /></label>
          <p className="text-sm">{t.drag}</p>
        </section>
      ) : (
        <section className="space-y-2">
          <p data-testid="reading"><b className="text-3xl font-black">{nf(angle)}°</b> <span className="text-sm">({t.other}: {nf(180 - angle)}°)</span></p>
          <label className="block space-y-1 text-sm"><span className="font-semibold">{t.arm}</span><input type="range" min={0} max={180} step={0.5} value={angle} onChange={e => setAngle(+e.target.value)} className="w-full accent-accent" /></label>
          <p className="text-sm">{t.angleHint}</p>
        </section>
      )}

      {view === 'ruler' && (
        <section className="space-y-3 border-t-2 border-border pt-4">
          <h2 className={h2}>{t.cal}</h2>
          <ol className="list-inside list-decimal text-sm"><li>{t.step1}</li><li>{t.step2}</li><li>{t.step3}</li></ol>
          <label className="block max-w-xs space-y-1 text-sm"><span className="font-semibold">{t.with}</span>
            <select value={ref} onChange={e => setRef(e.target.value as Reference)} className="w-full border-2 border-border bg-muted p-2 text-sm">{(Object.keys(REFERENCES) as Reference[]).map(r => <option key={r} value={r}>{t.refs[r]}</option>)}</select></label>
          <div className="flex items-center gap-2">
            <button type="button" aria-label={t.smaller} onClick={() => setDraft(Math.max(LIMITS.min, trial - 0.01))} className="border-2 border-border bg-muted p-2"><Minus className="h-5 w-5" /></button>
            <input type="range" aria-label={t.size} min={LIMITS.min} max={Math.max(10, Math.min(LIMITS.max, perMm))} step={0.01} value={trial} onChange={e => setDraft(+e.target.value)} className="min-w-0 flex-1 accent-accent" />
            <button type="button" aria-label={t.larger} onClick={() => setDraft(Math.min(LIMITS.max, trial + 0.01))} className="border-2 border-border bg-muted p-2"><Plus className="h-5 w-5" /></button>
          </div>
          <div className="overflow-x-auto pb-1">
            <div data-testid="shape" className={`border-2 border-accent bg-accent/20 ${shape.round ? 'rounded-full' : ''}`} style={{ width: shapeW * trial, height: shapeH * trial, borderRadius: shape.round ? undefined : 3.18 * trial, boxSizing: 'border-box' }} />
          </div>
          <Button onClick={() => { setSaved(trial * ratio); setDraft(null); }}>{t.save}</Button>
          <details className="text-sm"><summary className="cursor-pointer font-bold">{t.diag}</summary>
            <div className="mt-2 flex max-w-sm items-end gap-3"><DecimalInput label={t.diagonal} value={inches} onChange={setInches} lang={lang} suffix="inch" />
              <Button variant="secondary" disabled={!(inches >= 2 && inches <= 120)} onClick={() => { const v = deviceFromDiagonal(window.screen.width, window.screen.height, inches, ratio); if (v && isScale(v)) { setSaved(v); setDraft(null); } }}>{t.use}</Button></div>
          </details>
        </section>
      )}
      <p className="text-sm text-muted-foreground">{t.note}</p>
    </div>
  );
}
