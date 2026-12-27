import { useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { SHAPES, CONCRETE_MIX, LENGTH_UNITS, UBIN_M2, areaIn, concrete, measure, paint, tiles, volumeIn, type Grade, type LengthUnit, type ShapeError } from '@/tools/calculators/geometry.lib';
import { formatMath } from '@/tools/calculators/mathnum.lib';
import type { Lang } from '@/i18n/config';
import { DecimalInput } from './DecimalInput';
import { ResultBox, TabBar, selectCls } from './MathParts';
import { ShapeDrawing } from './ShapeDrawing';

const TR = {
  en: {
    intro: 'Pick a shape, fill in its measurements and get the area, perimeter, volume and surface in several units, with the formula. Or estimate paint, tiles and concrete for a job.',
    mode: 'What to work out', tabs: { flat: 'Area (flat shapes)', solid: 'Volume (solids)', material: 'Paint, tiles, concrete' }, shape: 'Shape', unit: 'Unit of the measurements', diameter: 'I measured the diameter', dia: 'Diameter d', scale: 'The sketch is not to scale.',
    area: 'Area', perimeter: 'Perimeter', arc: 'Arc length', volume: 'Volume', surface: 'Total surface', lateral: 'Side surface', slant: 'Slant height', formula: 'Formulas', other: 'In other units', copy: 'Copy results',
    ubin: 'Size of 1 ubin / bata / tumbak (m²)', ubinNote: 'These traditional units are not official. 14.0625 m² (3.75 m × 3.75 m) is the size usually given; some areas use 14 m² or another size, so ask locally and change it here. Land certificates use m².',
    err: { positive: 'Fill in every measurement with a number above 0.', triangle: 'These sides cannot form a triangle: each side must be shorter than the other two together. Check the lengths, and the diagonal for a plot of land.', inner: 'The inner radius must be smaller than the outer radius.', angle: 'The angle can be at most 360 degrees.', sides: 'The number of sides must be a whole number from 3 to 1000.', large: 'This number is too large.' } as Record<ShapeError, string>,
    job: 'Job', jobs: { paint: 'Paint', tile: 'Tiles', concrete: 'Concrete' }, source: 'Start from', known: { paint: 'A known area', tile: 'A known area', concrete: 'A known volume' }, dims: { paint: 'Room size (4 walls)', tile: 'Floor size', concrete: 'Slab size' },
    len: 'Length', wid: 'Width', wall: 'Wall height', ceiling: 'Paint the ceiling too', openings: 'Doors and windows', coats: 'Coats', coverage: 'Coverage of 1 litre, one coat', waste: 'Extra for waste', can: 'Can size', tileW: 'Tile width', tileH: 'Tile length', perBox: 'Tiles per box', pcs: 'pcs', thick: 'Thickness', grade: 'Concrete grade', sack: 'Cement sack', vol: 'Volume',
    need: 'You need about', cans: (n: string, c: string) => `${n} cans of ${c} L`, litres: 'Paint', net: 'Area to paint', tileCount: (n: string) => `${n} tiles`, boxes: 'Boxes', exact: 'Without extra', covers: 'The boxes cover', sacks: (n: string, k: string) => `${n} sacks of cement (${k} kg)`, total: 'Concrete with extra', cement: 'Cement', sand: 'Sand', gravel: 'Gravel', water: 'Water',
    paintNote: 'An estimate. The coverage is printed on the can, often 8 to 12 m² per litre for one coat, and rough or dark walls take more.', tileNote: 'An estimate that ignores the joints. Buy 10% extra for straight laying and about 15% for a diagonal pattern, from the same batch.',
    concreteNote: 'Material per m³ from SNI 7394:2008 (gravel up to 30 mm, slump 12 ± 2 cm); sand and gravel in m³ use its bulk densities of 1,400 and 1,350 kg/m³. This is a shopping estimate only. Have an engineer decide the grade and reinforcement of anything that carries load.', estErr: 'Fill in numbers above 0. Doors and windows must be smaller than the walls.', use: { paint: 'Estimate paint for this area', tile: 'Estimate tiles for this area', concrete: 'Estimate concrete for this volume' },
  },
  id: {
    intro: 'Pilih bangunnya, isi ukurannya, lalu lihat luas, keliling, volume, dan luas permukaan dalam beberapa satuan beserta rumusnya. Atau perkirakan kebutuhan cat, keramik, dan beton.',
    mode: 'Yang ingin dihitung', tabs: { flat: 'Luas (bangun datar)', solid: 'Volume (bangun ruang)', material: 'Cat, keramik, beton' }, shape: 'Bangun', unit: 'Satuan ukuran', diameter: 'Yang saya ukur diameternya', dia: 'Diameter d', scale: 'Gambar tidak sesuai skala.',
    area: 'Luas', perimeter: 'Keliling', arc: 'Panjang busur', volume: 'Volume', surface: 'Luas permukaan', lateral: 'Luas selimut', slant: 'Garis pelukis', formula: 'Rumus', other: 'Dalam satuan lain', copy: 'Salin hasil',
    ubin: 'Ukuran 1 ubin / bata / tumbak (m²)', ubinNote: 'Satuan tradisional ini tidak resmi. Ukuran yang umum disebut adalah 14,0625 m² (3,75 m × 3,75 m); ada daerah yang memakai 14 m² atau ukuran lain, jadi tanyakan kebiasaan setempat dan ubah di sini. Sertifikat tanah memakai m².',
    err: { positive: 'Isi semua ukuran dengan angka di atas 0.', triangle: 'Sisi-sisi ini tidak bisa membentuk segitiga: setiap sisi harus lebih pendek daripada jumlah dua sisi lainnya. Periksa panjangnya, juga diagonalnya untuk tanah.', inner: 'Jari-jari dalam harus lebih kecil daripada jari-jari luar.', angle: 'Sudutnya paling besar 360 derajat.', sides: 'Banyak sisi harus bilangan bulat dari 3 sampai 1000.', large: 'Angka ini terlalu besar.' } as Record<ShapeError, string>,
    job: 'Pekerjaan', jobs: { paint: 'Cat', tile: 'Keramik', concrete: 'Beton cor' }, source: 'Mulai dari', known: { paint: 'Luas yang sudah diketahui', tile: 'Luas yang sudah diketahui', concrete: 'Volume yang sudah diketahui' }, dims: { paint: 'Ukuran ruangan (4 dinding)', tile: 'Ukuran lantai', concrete: 'Ukuran cor' },
    len: 'Panjang', wid: 'Lebar', wall: 'Tinggi dinding', ceiling: 'Plafon juga dicat', openings: 'Pintu dan jendela', coats: 'Jumlah lapis', coverage: 'Daya sebar 1 liter, satu lapis', waste: 'Cadangan', can: 'Isi kaleng', tileW: 'Lebar keramik', tileH: 'Panjang keramik', perBox: 'Isi per dus', pcs: 'buah', thick: 'Tebal', grade: 'Mutu beton', sack: 'Semen per sak', vol: 'Volume',
    need: 'Kira-kira perlu', cans: (n: string, c: string) => `${n} kaleng isi ${c} L`, litres: 'Cat', net: 'Luas yang dicat', tileCount: (n: string) => `${n} keramik`, boxes: 'Dus', exact: 'Tanpa cadangan', covers: 'Dus itu cukup untuk', sacks: (n: string, k: string) => `${n} sak semen (${k} kg)`, total: 'Beton dengan cadangan', cement: 'Semen', sand: 'Pasir', gravel: 'Kerikil', water: 'Air',
    paintNote: 'Hanya perkiraan. Daya sebar tertulis di kaleng, sering kali 8 sampai 12 m² per liter untuk satu lapis, dan dinding kasar atau gelap perlu lebih banyak.', tileNote: 'Hanya perkiraan dan nat tidak dihitung. Beli cadangan 10% untuk pemasangan lurus dan sekitar 15% untuk pola diagonal, dari kode produksi yang sama.',
    concreteNote: 'Kebutuhan bahan per m³ dari SNI 7394:2008 (kerikil maksimal 30 mm, slump 12 ± 2 cm); pasir dan kerikil dalam m³ memakai bobot isi 1.400 dan 1.350 kg/m³ dari standar yang sama. Ini hanya perkiraan belanja. Mutu dan tulangan untuk bagian yang menahan beban harus ditentukan ahli bangunan.', estErr: 'Isi angka di atas 0. Luas pintu dan jendela harus lebih kecil daripada dinding.', use: { paint: 'Hitung cat untuk luas ini', tile: 'Hitung keramik untuk luas ini', concrete: 'Hitung beton untuk volume ini' },
  },
};
type Tab = 'flat' | 'solid' | 'material';
type Job = 'paint' | 'tile' | 'concrete';
const START = { area: 50, volume: 1, length: 4, width: 3, height: 3, openings: 4, coats: 2, coverage: 10, waste: 10, can: 5, tileW: 40, tileH: 40, perBox: 6, thick: 10, sack: 50 };
const UNIT_NAMES: Record<LengthUnit, string> = { mm: 'mm', cm: 'cm', m: 'm', km: 'km', in: 'inch', ft: 'ft', yd: 'yard' };

export default function AreaVolumeCalculator({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en', t = TR[L];
  const [tab, setTab] = useState<Tab>('flat');
  const [ids, setIds] = useState({ flat: 'rectangle', solid: 'cylinder' });
  const [unit, setUnit] = useState<LengthUnit>('m');
  const [values, setValues] = useState<Record<string, Record<string, number>>>({});
  const [diameter, setDiameter] = useState(false);
  const [ubin, setUbin] = useState(UBIN_M2);
  const [job, setJob] = useState<Job>('paint');
  const [known, setKnown] = useState(false);
  const [ceiling, setCeiling] = useState(false);
  const [grade, setGrade] = useState<Grade>('K225');
  const [e, setE] = useState(START);
  const f = (n: number | undefined) => formatMath(n, L, 8);

  const shape = SHAPES.find(s => s.id === ids[tab === 'solid' ? 'solid' : 'flat'])!;
  const v = values[shape.id] ?? Object.fromEntries(shape.fields.map(x => [x.key, x.start]));
  const round = shape.fields.some(x => x.key === 'r') && !shape.fields.some(x => x.key === 'R'), useD = round && diameter;
  const r = measure(shape.id, useD ? { ...v, r: v.r / 2 } : v), k = LENGTH_UNITS[unit];
  const letter = (key: string) => {
    if (key === 'r' && useD) return 'd';
    const label = shape.fields.find(x => x.key === key)!.label[L];
    return key === 'e' ? 'e' : key === 'angle' ? 'α' : label.split(' ').pop()!;
  };
  const drawn = (key: string) => { const x = shape.fields.find(q => q.key === key)!; return `${letter(key)} = ${formatMath(v[key], L, 5)}${x.kind === 'angle' ? '°' : ''}`; };

  const rows: [string, string, string][] = typeof r === 'string' ? [] : ([
    ['area', t.area, r.area, '²'], ['volume', t.volume, r.volume, '³'], ['surface', t.surface, r.surface, '²'], ['lateral', t.lateral, r.lateral, '²'], ['perimeter', t.perimeter, r.perimeter, ''], ['arc', t.arc, r.arc, ''], ['slant', t.slant, r.slant, ''],
  ] as [string, string, number | undefined, string][]).flatMap(([id, name, x, p]) => (x === undefined ? [] : [[id, name, `${f(x)} ${UNIT_NAMES[unit]}${p}`] as [string, string, string]]));
  const main = rows[0], base = typeof r === 'string' ? null : r.area !== undefined ? { kind: 'area' as const, si: r.area * k * k } : { kind: 'volume' as const, si: r.volume! * k ** 3 };
  const units = base ? (base.kind === 'area' ? areaIn(base.si, ubin) : volumeIn(base.si)) : [];

  const num = (key: keyof typeof START, label: string, suffix: string) => <DecimalInput key={key} label={label} value={e[key]} onChange={n => setE(x => ({ ...x, [key]: n }))} lang={L} suffix={suffix} />;
  const est = (j: Job, si: number) => { setJob(j); setKnown(true); setE(x => ({ ...x, [j === 'concrete' ? 'volume' : 'area']: Number(si.toPrecision(6)) })); setTab('material'); };
  const floor = e.length * e.width, area = known ? e.area : job === 'tile' ? floor : 2 * (e.length + e.width) * e.height + (ceiling ? floor : 0);
  const p = job === 'paint' ? paint({ area, openings: e.openings, coats: e.coats, coverage: e.coverage, waste: e.waste, can: e.can }) : null;
  const q = job === 'tile' ? tiles({ area, tileW: e.tileW, tileH: e.tileH, waste: e.waste, perBox: e.perBox }) : null;
  const c = job === 'concrete' ? concrete({ volume: known ? e.volume : (floor * e.thick) / 100, grade, waste: e.waste, sack: e.sack }) : null;
  const n1 = (x: number) => formatMath(Number(x.toFixed(2)), L), whole = (x: number) => formatMath(Math.round(x), L);
  const answer: { head: string; rows: [string, string][]; note: string } | null = p
    ? { head: t.cans(n1(p.cans), n1(e.can)), rows: [[t.litres, `${n1(p.litres)} L`], [t.net, `${n1(p.net)} m²`]], note: t.paintNote }
    : q ? { head: t.tileCount(n1(q.count)), rows: [[t.boxes, n1(q.boxes)], [t.exact, n1(q.exact)], [t.covers, `${n1(q.coverage)} m²`]], note: t.tileNote }
      : c ? { head: t.sacks(n1(c.sacks), n1(e.sack)), rows: [[t.total, `${n1(c.volume)} m³`], [t.cement, `${whole(c.cement)} kg`], [t.sand, `${whole(c.sand)} kg (${n1(c.sandM3)} m³)`], [t.gravel, `${whole(c.gravel)} kg (${n1(c.gravelM3)} m³)`], [t.water, `${whole(c.water)} L`]], note: t.concreteNote } : null;

  const cells = (list: [string, string, string?][]) => <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">{list.map(([a, b, id]) => <div key={a} className="min-w-0 border-2 border-border p-3"><dt className="text-xs text-muted-foreground">{a}</dt><dd data-testid={id} className="break-words text-base font-bold tabular-nums">{b}</dd></div>)}</dl>;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <TabBar label={t.mode} value={tab} onChange={setTab} tabs={(['flat', 'solid', 'material'] as const).map(id => ({ id, name: t.tabs[id] }))} />

      {tab !== 'material' ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.shape}</span>
              <select value={shape.id} onChange={x => setIds(i => ({ ...i, [tab]: x.target.value }))} className={selectCls}>{SHAPES.filter(s => s.dim === (tab === 'flat' ? 2 : 3)).map(s => <option key={s.id} value={s.id}>{s.name[L]}</option>)}</select></label>
            <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.unit}</span>
              <select value={unit} onChange={x => setUnit(x.target.value as LengthUnit)} className={selectCls}>{(Object.keys(LENGTH_UNITS) as LengthUnit[]).map(u => <option key={u} value={u}>{UNIT_NAMES[u]}</option>)}</select></label>
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <div data-testid="fields" className="space-y-3">
              {shape.fields.map(x => <DecimalInput key={`${shape.id}-${x.key}`} label={x.key === 'r' && useD ? t.dia : x.label[L]} value={v[x.key]} onChange={n => setValues(o => ({ ...o, [shape.id]: { ...v, [x.key]: n } }))} lang={L} suffix={x.kind === 'angle' ? '°' : x.kind === 'count' ? undefined : UNIT_NAMES[unit]} />)}
              {round && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={diameter} onChange={x => setDiameter(x.target.checked)} className="h-4 w-4 accent-accent" />{t.diameter}</label>}
            </div>
            <figure><ShapeDrawing id={shape.id} n={drawn} label={shape.name[L]} diameter={useD} /><figcaption className="text-xs text-muted-foreground">{t.scale}</figcaption></figure>
          </div>
          {typeof r === 'string' ? <Alert variant="error">{t.err[r]}</Alert> : (
            <>
              <ResultBox title={main[1]}>{main[2]}</ResultBox>
              {rows.length > 1 && cells(rows.slice(1).map(([id, a, b]) => [a, b, id]))}
              <section className="space-y-2">
                <h2 className="text-sm font-black uppercase tracking-wide">{t.other}</h2>
                <table data-testid="units" className="w-full max-w-md text-sm tabular-nums"><tbody>{units.map(u => <tr key={u.id} className="border-b border-border"><td className="py-1 text-muted-foreground">{u.symbol}</td><td className="py-1 text-right font-bold">{f(u.value)}</td></tr>)}</tbody></table>
                {tab === 'flat' && <><div className="max-w-xs"><DecimalInput label={t.ubin} value={ubin} onChange={setUbin} lang={L} suffix="m²" /></div><p className="text-xs text-muted-foreground">{t.ubinNote}</p></>}
              </section>
              <div className="flex flex-wrap gap-2">
                <CopyButton label={t.copy} value={[...rows.map(([, a, b]) => `${a}: ${b}`), ...units.map(u => `${f(u.value)} ${u.symbol}`)].join('\n')} />
                {base!.kind === 'area' ? <><Button variant="secondary" onClick={() => est('paint', base!.si)}>{t.use.paint}</Button><Button variant="secondary" onClick={() => est('tile', base!.si)}>{t.use.tile}</Button></> : <Button variant="secondary" onClick={() => est('concrete', base!.si)}>{t.use.concrete}</Button>}
              </div>
              <section className="space-y-1 border-2 border-border p-3 text-sm"><h2 className="font-black uppercase tracking-wide">{t.formula}</h2>{shape.formulas.map(x => <p key={x.en} className="break-words font-semibold">{x[L]}</p>)}</section>
            </>
          )}
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.job}</span><select value={job} onChange={x => setJob(x.target.value as Job)} className={selectCls}>{(['paint', 'tile', 'concrete'] as const).map(j => <option key={j} value={j}>{t.jobs[j]}</option>)}</select></label>
            <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.source}</span><select value={known ? 'known' : 'dims'} onChange={x => setKnown(x.target.value === 'known')} className={selectCls}><option value="dims">{t.dims[job]}</option><option value="known">{t.known[job]}</option></select></label>
          </div>
          <div data-testid="job" className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
            {known ? (job === 'concrete' ? num('volume', t.vol, 'm³') : num('area', t.area, 'm²')) : <>{num('length', t.len, 'm')}{num('width', t.wid, 'm')}{job === 'paint' && num('height', t.wall, 'm')}{job === 'concrete' && num('thick', t.thick, 'cm')}</>}
            {job === 'paint' && <>{num('openings', t.openings, 'm²')}{num('coats', t.coats, '×')}{num('coverage', t.coverage, 'm²')}{num('can', t.can, 'L')}</>}
            {job === 'tile' && <>{num('tileW', t.tileW, 'cm')}{num('tileH', t.tileH, 'cm')}{num('perBox', t.perBox, t.pcs)}</>}
            {job === 'concrete' && <>
              <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.grade}</span><select value={grade} onChange={x => setGrade(x.target.value as Grade)} className={selectCls}>{Object.keys(CONCRETE_MIX).map(g => <option key={g} value={g}>{g}</option>)}</select></label>
              {num('sack', t.sack, 'kg')}</>}
            {num('waste', t.waste, '%')}
          </div>
          {job === 'paint' && !known && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ceiling} onChange={x => setCeiling(x.target.checked)} className="h-4 w-4 accent-accent" />{t.ceiling}</label>}
          {answer ? <><ResultBox title={t.need}>{answer.head}</ResultBox>{cells(answer.rows)}<p className="text-xs text-muted-foreground">{answer.note}</p></> : <Alert variant="error">{t.estErr}</Alert>}
        </>
      )}
    </div>
  );
}
