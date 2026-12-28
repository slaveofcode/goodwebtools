import { useEffect, useRef, useState } from 'react';
import { Compass, LocateFixed, Square } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { Segmented } from '@/components/ui/Segmented';
import { useStored } from '@/hooks/useStored';
import { qiblaBearing } from '@/tools/calculators/prayer.lib';
import { locatePlace } from '@/tools/calculators/prayer-place';
import { askOrientation, headingOf, levelOf, pointName, smoothAngle, turnTo, watchOrientation, type Level } from '@/tools/testers/orientation.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    show: 'Show', compass: 'Compass', level: 'Spirit level', start: 'Start the sensors', stop: 'Stop', waiting: 'Waiting for the sensors…',
    none: 'This device sends no motion data. Computers and some tablets have no such sensors. Open this page on a phone.', noneLink: 'Copy the link',
    denied: 'The sensors were refused. On an iPhone, close this tab, open the page again and choose Allow. On Android, check that motion sensors are allowed in the site settings of the browser. A computer usually has no such sensors, so use a phone.',
    noNorth: 'This device has motion sensors but no compass, or the browser does not share it. The spirit level still works.',
    flat: 'Hold the phone flat, like a plate. The number is the direction in which its top edge points.', names: { N: 'North', NE: 'North-east', E: 'East', SE: 'South-east', S: 'South', SW: 'South-west', W: 'West', NW: 'North-west' } as Record<string, string>,
    accuracy: (n: string) => `The phone says it may be off by ${n}°.`, bad: 'The compass is not accurate now. Move the phone in a figure eight a few times, away from metal, magnets, speakers and magnetic cases.',
    qibla: 'Show the Qibla from my location', qiblaIs: (n: string) => `Qibla: ${n}° (purple arrow)`, qiblaTurn: 'Turn until the purple arrow points up.', qiblaOk: 'You are facing the Qibla.', noPlace: 'Your location could not be read. Allow it and try again.',
    round: 'Lying flat', edge: 'Standing on an edge', isLevel: 'Level', tilt: 'Tilt', sides: 'left – right', ends: 'top – bottom', zero: 'Set this as level', unzero: 'Remove my zero', zeroHint: 'A camera bump or a case tilts the phone. Put it on a surface you know is level and press “Set this as level”.', zeroed: 'Measured from your own zero.',
    note: 'The compass shows magnetic north. True north on a map differs by an amount that depends on the place, in Indonesia only a few degrees. Phone sensors are good to about a degree for the level and several degrees for the compass, so do not rely on them for building work or navigation in danger.',
  },
  id: {
    show: 'Tampilkan', compass: 'Kompas', level: 'Waterpas', start: 'Nyalakan sensor', stop: 'Berhenti', waiting: 'Menunggu sensor…',
    none: 'Perangkat ini tidak mengirim data gerak. Komputer dan sebagian tablet tidak punya sensornya. Buka halaman ini di HP.', noneLink: 'Salin tautan',
    denied: 'Izin sensor ditolak. Di iPhone, tutup tab ini, buka lagi halamannya, lalu pilih Izinkan. Di Android, periksa apakah sensor gerak diizinkan di setelan situs pada browser. Komputer biasanya tidak punya sensor ini, jadi pakailah HP.',
    noNorth: 'Perangkat ini punya sensor gerak tetapi tidak punya kompas, atau browser tidak membagikannya. Waterpas tetap bisa dipakai.',
    flat: 'Pegang HP mendatar seperti piring. Angkanya adalah arah yang ditunjuk sisi atas HP.', names: { U: 'Utara', TL: 'Timur laut', T: 'Timur', TG: 'Tenggara', S: 'Selatan', BD: 'Barat daya', B: 'Barat', BL: 'Barat laut' } as Record<string, string>,
    accuracy: (n: string) => `Menurut HP, arahnya bisa meleset ${n}°.`, bad: 'Kompas sedang tidak akurat. Gerakkan HP membentuk angka delapan beberapa kali, jauh dari logam, magnet, speaker, dan casing bermagnet.',
    qibla: 'Tampilkan kiblat dari lokasi saya', qiblaIs: (n: string) => `Kiblat: ${n}° (panah ungu)`, qiblaTurn: 'Putar sampai panah ungu menunjuk ke atas.', qiblaOk: 'Anda menghadap kiblat.', noPlace: 'Lokasi Anda tidak terbaca. Izinkan lalu coba lagi.',
    round: 'Mendatar', edge: 'Berdiri pada sisinya', isLevel: 'Rata', tilt: 'Kemiringan', sides: 'kiri – kanan', ends: 'atas – bawah', zero: 'Jadikan ini titik rata', unzero: 'Hapus titik nol saya', zeroHint: 'Tonjolan kamera atau casing membuat HP miring. Letakkan di permukaan yang pasti rata lalu tekan “Jadikan ini titik rata”.', zeroed: 'Diukur dari titik nol Anda sendiri.',
    note: 'Kompas menunjukkan utara magnetik. Bedanya dengan utara sejati di peta bergantung pada tempatnya, di Indonesia hanya beberapa derajat. Sensor HP teliti sekitar satu derajat untuk waterpas dan beberapa derajat untuk kompas, jadi jangan diandalkan untuk pekerjaan bangunan atau navigasi dalam keadaan bahaya.',
  },
};

type State = 'off' | 'waiting' | 'on' | 'none' | 'denied';
interface Zero { x: number; y: number; edge: number }
const NO_ZERO: Zero = { x: 0, y: 0, edge: 0 };
const isZero = (v: unknown): v is Zero => !!v && ['x', 'y', 'edge'].every(k => typeof (v as Record<string, unknown>)[k] === 'number');

export default function CompassLevel({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [view, setView] = useState<'compass' | 'level'>('compass');
  const [state, setState] = useState<State>('off');
  const [heading, setHeading] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [level, setLevel] = useState<Level | null>(null);
  const [waited, setWaited] = useState(false);
  const [zero, setZero] = useStored<Zero>('gwt:level-zero', NO_ZERO, isZero);
  const [qibla, setQibla] = useState<number | null>(null);
  const [noPlace, setNoPlace] = useState(false);
  const [url, setUrl] = useState('');
  const stop = useRef<() => void>();
  const dial = useRef(0);

  useEffect(() => { setUrl(location.href.split(/[?#]/)[0]); return () => stop.current?.(); }, []);

  const start = async () => {
    setHeading(null); setLevel(null); setAccuracy(null); setWaited(false);
    const answer = await askOrientation();
    if (answer !== 'ok') { setState(answer); return; }
    stop.current?.();
    setState('waiting');
    let head: number | null = null, beta: number | null = null, gamma = 0, frame = 0, seen = false;
    const draw = () => {
      frame = 0;
      if (head !== null) { setHeading(head); }
      if (beta !== null) setLevel(levelOf(beta, gamma));
    };
    const off = watchOrientation(e => {
      const h = headingOf(e, screen.orientation?.angle ?? 0);
      if (h !== null) head = head === null ? h : smoothAngle(head, h, 0.25);
      if (typeof e.webkitCompassAccuracy === 'number') setAccuracy(e.webkitCompassAccuracy);
      if (e.beta !== null && e.gamma !== null) {
        // Near 90° gamma jumps between its two ends, so only small changes are smoothed.
        const near = beta !== null && Math.abs(e.beta - beta) < 20 && Math.abs(e.gamma - gamma) < 20;
        beta = near ? beta! + (e.beta - beta!) * 0.3 : e.beta;
        gamma = near ? gamma + (e.gamma - gamma) * 0.3 : e.gamma;
      }
      if (h === null && e.beta === null) return; // a computer may send one empty reading
      if (!seen) { seen = true; setState('on'); }
      frame ||= requestAnimationFrame(draw);
    });
    const timer = setTimeout(() => { setWaited(true); if (!seen) { end(); setState('none'); } }, 3000);
    const end = () => { off(); clearTimeout(timer); cancelAnimationFrame(frame); };
    stop.current = end;
  };

  const nf = (n: number, d = 0) => (Math.abs(n) < 0.05 ? 0 : n).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  if (heading !== null) dial.current = turnTo(dial.current, -heading);
  const shown = heading === null ? null : Math.round(heading) % 360;
  const facing = qibla !== null && heading !== null && Math.abs(turnTo(heading, qibla) - heading) < 3;
  const own = zero.x !== 0 || zero.y !== 0 || zero.edge !== 0;
  const lv = level && (level.mode === 'flat' ? { ...level, x: level.x - zero.x, y: level.y - zero.y } : { ...level, x: level.x - zero.edge });
  const total = lv && (lv.mode === 'flat' ? (own ? Math.hypot(lv.x, lv.y) : lv.total) : Math.abs(lv.x));
  const isLevel = total !== null && total < 0.5;
  const bubble = (deg: number, reach: number) => Math.max(-reach, Math.min(reach, (deg / 15) * reach));

  return (
    <div className="space-y-5">
      <Segmented label={t.show} value={view} onChange={setView} options={[{ value: 'compass', label: t.compass }, { value: 'level', label: t.level }]} />
      <div className="flex flex-wrap gap-3">
        {state === 'on' || state === 'waiting' ? <Button variant="secondary" onClick={() => { stop.current?.(); setState('off'); }}><Square className="h-4 w-4" />{t.stop}</Button> : <Button onClick={() => void start()}><Compass className="h-4 w-4" />{t.start}</Button>}
      </div>
      {state === 'waiting' && <p role="status" className="text-sm font-semibold">{t.waiting}</p>}
      {state === 'none' && <div className="space-y-2"><Alert variant="error">{t.none}</Alert><CopyButton value={url} label={t.noneLink} /></div>}
      {state === 'denied' && <Alert variant="error">{t.denied}</Alert>}

      {view === 'compass' ? (
        <section className="space-y-3 text-center">
          {state === 'on' && waited && heading === null && <Alert variant="error">{t.noNorth}</Alert>}
          <p data-testid="heading" className="text-5xl font-black tabular-nums">{shown === null ? '–' : `${shown}°`}</p>
          <p className="min-h-[1.5rem] font-bold">{shown === null ? '' : t.names[pointName(shown, lang)]}</p>
          <svg viewBox="-110 -118 220 230" className="mx-auto w-full max-w-sm" role="img" aria-label={t.compass}>
            <polygon points="0,-100 -7,-116 7,-116" fill="#dc2626" />
            <g style={{ transform: `rotate(${dial.current}deg)` }}>
              <circle r="98" fill="none" stroke="currentColor" strokeWidth="3" />
              {Array.from({ length: 72 }, (_, i) => <line key={i} y1="-96" y2={i % 6 === 0 ? -84 : -90} stroke="currentColor" strokeWidth={i % 18 === 0 ? 3 : 1} transform={`rotate(${i * 5})`} />)}
              {Array.from({ length: 12 }, (_, i) => i * 30).filter(d => d % 90).map(d => <text key={d} y="-72" textAnchor="middle" fontSize="9" fill="currentColor" transform={`rotate(${d})`}>{d}</text>)}
              {[0, 90, 180, 270].map(d => <text key={d} y="-62" textAnchor="middle" fontSize="20" fontWeight="900" fill={d ? 'currentColor' : '#dc2626'} transform={`rotate(${d})`}>{pointName(d, lang)}</text>)}
              <polygon points="0,-52 -8,0 8,0" fill="#dc2626" /><polygon points="0,52 -8,0 8,0" fill="currentColor" />
              {qibla !== null && <g transform={`rotate(${qibla})`}><line y1="-20" y2="-80" stroke="#7c3aed" strokeWidth="6" strokeLinecap="round" /><polygon points="0,-97 -10,-76 10,-76" fill="#7c3aed" /></g>}
            </g>
          </svg>
          <p className="text-sm">{t.flat}</p>
          {accuracy !== null && heading !== null && (accuracy < 0 || accuracy > 20 ? <p className="border-2 border-border bg-amber-300 p-3 text-sm font-medium text-black">{t.bad}</p> : <p className="text-sm">{t.accuracy(nf(accuracy))}</p>)}
          {qibla === null
            ? <Button variant="secondary" onClick={() => { setNoPlace(false); locatePlace('', p => setQibla(qiblaBearing(p.lat, p.lng)), () => setNoPlace(true)); }}><LocateFixed className="h-4 w-4" />{t.qibla}</Button>
            : <p data-testid="qibla" className={`font-bold ${facing ? 'border-2 border-border bg-green-400 p-2 text-black' : ''}`}>{t.qiblaIs(nf(qibla, 1))}. {facing ? t.qiblaOk : heading !== null && t.qiblaTurn}</p>}
          {noPlace && <Alert variant="error">{t.noPlace}</Alert>}
        </section>
      ) : (
        <section className="space-y-3 text-center">
          <p data-testid="tilt" className={`mx-auto max-w-xs border-2 border-border py-2 text-5xl font-black tabular-nums ${isLevel ? 'bg-green-400 text-black' : 'bg-muted'}`}>{total === null ? '–' : `${nf(total, 1)}°`}</p>
          <p className="min-h-[1.5rem] font-bold">{lv && `${lv.mode === 'flat' ? t.round : t.edge}${isLevel ? ` · ${t.isLevel}` : ''}`}</p>
          {!lv || lv.mode === 'flat' ? (
            <svg viewBox="-104 -104 208 208" className="mx-auto w-full max-w-xs" role="img" aria-label={t.level}>
              <circle r="100" fill="none" stroke="currentColor" strokeWidth="4" />
              <circle r="60" fill="none" stroke="currentColor" strokeOpacity="0.4" /><circle r="24" fill="none" stroke="currentColor" strokeWidth="2" />
              <line x1="-100" x2="100" stroke="currentColor" strokeOpacity="0.4" /><line y1="-100" y2="100" stroke="currentColor" strokeOpacity="0.4" />
              {lv && (() => { const d = Math.hypot(lv.x, lv.y), k = d ? bubble(d, 80) / d : 0; return <circle cx={lv.x * k} cy={-lv.y * k} r="20" fill={isLevel ? '#22c55e' : '#7c3aed'} fillOpacity="0.85" stroke="currentColor" />; })()}
            </svg>
          ) : (
            <svg viewBox="-154 -34 308 68" className="mx-auto w-full max-w-md" role="img" aria-label={t.level}>
              <rect x="-150" y="-30" width="300" height="60" rx="30" fill="none" stroke="currentColor" strokeWidth="4" />
              <line x1="-26" x2="-26" y1="-30" y2="30" stroke="currentColor" strokeWidth="2" /><line x1="26" x2="26" y1="-30" y2="30" stroke="currentColor" strokeWidth="2" />
              <circle cx={bubble(lv.x, 124)} r="22" fill={isLevel ? '#22c55e' : '#7c3aed'} fillOpacity="0.85" stroke="currentColor" />
            </svg>
          )}
          {lv?.mode === 'flat' && <p className="text-sm tabular-nums">{t.sides}: {nf(lv.x, 1)}° · {t.ends}: {nf(lv.y, 1)}°</p>}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button variant="secondary" disabled={!level} onClick={() => level && setZero(z => (level.mode === 'flat' ? { ...z, x: level.x, y: level.y } : { ...z, edge: level.x }))}>{t.zero}</Button>
            {own && <button type="button" className="text-sm font-bold underline" onClick={() => setZero(NO_ZERO)}>{t.unzero}</button>}
          </div>
          <p className="text-sm">{own ? t.zeroed : t.zeroHint}</p>
        </section>
      )}
      <p className="text-sm text-muted-foreground">{t.note}</p>
    </div>
  );
}
