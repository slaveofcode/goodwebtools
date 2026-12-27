import { useEffect, useRef, useState } from 'react';
import type { GrowthRow } from '@/tools/calculators/compound.lib';

const H = 260, TOP = 12, BOTTOM = 26, LEFT = 62, RIGHT = 10;
/** Tick steps of 1, 2 or 5 times a power of ten. */
function ticks(max: number): number[] {
  const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * p).find(s => s >= raw)!;
  return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);
}

/** Stacked areas: money paid in, with the interest on top. Hover, touch or use the arrow keys to read a year. */
export function GrowthChart({ rows, label, names, money, short, year }: {
  rows: GrowthRow[]; label: string; names: { paid: string; interest: string; balance: string }; money: (n: number) => string; short: (n: number) => string; year: (months: number) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(340);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(220, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const end = rows[rows.length - 1], top = Math.max(...rows.map(r => r.balance)) * 1.04;
  const x = (m: number) => LEFT + (m / end.months) * (w - LEFT - RIGHT), y = (v: number) => H - BOTTOM - (v / top) * (H - TOP - BOTTOM);
  const line = (k: 'paid' | 'balance') => rows.map(r => `${x(r.months).toFixed(1)} ${y(r[k]).toFixed(1)}`).join('L');
  const back = (k: 'paid') => [...rows].reverse().map(r => `${x(r.months).toFixed(1)} ${y(r[k]).toFixed(1)}`).join('L');
  const every = [1, 2, 5, 10, 20].find(s => end.months / 12 / s <= (w < 500 ? 5 : 10)) ?? 25;
  const r = at === null ? null : rows[Math.min(at, rows.length - 1)];
  const pick = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left, m = ((clientX - left - LEFT) / (w - LEFT - RIGHT)) * end.months;
    setAt(rows.reduce((best, q, i) => (Math.abs(q.months - m) < Math.abs(rows[best].months - m) ? i : best), 0));
  };
  const swatch = (c: string) => <span aria-hidden="true" className={`inline-block h-3 w-3 shrink-0 ${c}`} />;
  const blue = 'bg-[#257de0] dark:bg-[#338ced]', orange = 'bg-[#f47230] dark:bg-[#e76624]';
  return (
    <figure className="space-y-2">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm"><span className="flex items-center gap-2">{swatch(orange)}{names.interest}</span><span className="flex items-center gap-2">{swatch(blue)}{names.paid}</span></div>
      <div ref={box} className="relative">
        <svg width={w} height={H} role="img" aria-label={label} tabIndex={0} data-testid="chart" className="block max-w-full touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-accent"
          onPointerMove={e => pick(e.clientX)} onPointerDown={e => pick(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); setAt(i => Math.max(0, Math.min(rows.length - 1, (i ?? (d > 0 ? -1 : rows.length)) + d))); } }}>
          {ticks(top).map(v => <g key={v}><path d={`M${LEFT} ${y(v)}H${w - RIGHT}`} className="stroke-foreground/15" /><text x={LEFT - 6} y={y(v) + 4} textAnchor="end" fontSize="11" className="fill-muted-foreground">{short(v)}</text></g>)}
          {rows.filter(q => q.months % (12 * every) === 0 || (end.months < 12 && q === end)).map(q => <text key={q.months} x={x(q.months)} y={H - 8} textAnchor={q === end ? 'end' : 'middle'} fontSize="11" className="fill-muted-foreground">{year(q.months)}</text>)}
          <path d={`M${line('balance')}L${back('paid')}z`} className="fill-[#f47230] dark:fill-[#e76624]" />
          <path d={`M${line('paid')}L${x(end.months)} ${y(0)}L${x(0)} ${y(0)}z`} className="fill-[#257de0] dark:fill-[#338ced]" />
          <path d={`M${line('paid')}`} fill="none" strokeWidth="2" className="stroke-background" />
          {r && <g className="stroke-foreground"><path d={`M${x(r.months)} ${TOP}V${H - BOTTOM}`} /><circle cx={x(r.months)} cy={y(r.balance)} r="4" className="fill-background" strokeWidth="2" /></g>}
        </svg>
        {r && (
          <div role="status" data-testid="tip" className="pointer-events-none absolute top-1 border-2 border-border bg-background p-2 text-xs tabular-nums" style={x(r.months) > w / 2 ? { right: w - x(r.months) + 8 } : { left: x(r.months) + 8 }}>
            <p className="font-bold">{year(r.months)}: {money(r.balance)}</p>
            <p className="flex items-center gap-1">{swatch(orange)}{names.interest}: {money(r.interest)}</p>
            <p className="flex items-center gap-1">{swatch(blue)}{names.paid}: {money(r.paid)}</p>
          </div>
        )}
      </div>
    </figure>
  );
}
