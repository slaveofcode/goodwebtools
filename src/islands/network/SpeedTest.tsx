import { useEffect, useRef, useState } from 'react';
import { Gauge, Square } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { MEASUREMENTS, dataUsedMB, fmtMbps, parseMeta, verdict, type ConnMeta } from '@/tools/network/speed.lib';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; start: string; again: string; stop: string; running: string; retrying: string; quick: string; full: string; dataNote: (mb: number) => string;
  download: string; upload: string; latency: string; jitter: string; you: string; ip: string; network: string; server: string;
  goodFor: string; video4k: string; calls: string; gaming: string; failed: string; privacy: string;
}> = {
  en: {
    intro: 'Test your internet speed — download, upload, latency (ping) and jitter — against Cloudflare’s worldwide network. Results stay on this page; they aren’t saved or sent anywhere.',
    start: 'Start test', again: 'Test again', stop: 'Stop', running: 'Testing…', retrying: 'A request was blocked — retrying…', quick: 'Quick test', full: 'Full test',
    dataNote: mb => `Uses about ${Math.round(mb)} MB of data.`, download: 'Download', upload: 'Upload', latency: 'Latency (ping)', jitter: 'Jitter',
    you: 'Your connection', ip: 'IP address', network: 'Network', server: 'Test server', goodFor: 'Good enough for',
    video4k: '4K video streaming', calls: 'Video calls', gaming: 'Online gaming', failed: 'The test couldn’t reach the test server. Check your connection and try again.',
    privacy: 'The test downloads and uploads data to speed.cloudflare.com (Cloudflare’s public speed test). Results aren’t logged.',
  },
  id: {
    intro: 'Tes kecepatan internet Anda — unduh, unggah, latensi (ping), dan jitter — ke jaringan global Cloudflare. Hasilnya hanya ada di halaman ini; tidak disimpan atau dikirim ke mana pun.',
    start: 'Mulai tes', again: 'Tes lagi', stop: 'Berhenti', running: 'Mengetes…', retrying: 'Ada permintaan yang diblokir — mencoba lagi…', quick: 'Tes cepat', full: 'Tes lengkap',
    dataNote: mb => `Memakai sekitar ${Math.round(mb)} MB kuota.`, download: 'Unduh', upload: 'Unggah', latency: 'Latensi (ping)', jitter: 'Jitter',
    you: 'Koneksi Anda', ip: 'Alamat IP', network: 'Jaringan', server: 'Server tes', goodFor: 'Cukup untuk',
    video4k: 'Streaming video 4K', calls: 'Panggilan video', gaming: 'Game online', failed: 'Tes tidak bisa menjangkau server. Periksa koneksi Anda lalu coba lagi.',
    privacy: 'Tes mengunduh dan mengunggah data ke speed.cloudflare.com (tes kecepatan publik Cloudflare). Hasilnya tidak dicatat.',
  },
};

interface Summary { download?: number; upload?: number; latency?: number; jitter?: number }
interface Engine { play(): void; pause(): void; onResultsChange: (p: unknown) => void; onFinish: (r: { getSummary(): Summary }) => void; onError: (m: string) => void; results: { getSummary(): Summary } }

export default function SpeedTest({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [plan, setPlan] = useState<'quick' | 'full'>('full');
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle');
  const [summary, setSummary] = useState<Summary>({});
  const [meta, setMeta] = useState<ConnMeta | null>(null);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState(false);
  const engineRef = useRef<Engine | null>(null);

  useEffect(() => { if (isMobileDevice()) setPlan('quick'); }, []);
  useEffect(() => () => engineRef.current?.pause(), []);

  // A request can be refused mid-test (e.g. a network or bot check blocking one
  // download); the whole test then restarts, up to MAX_RETRIES times.
  const MAX_RETRIES = 2;
  const runEngine = async (attempt: number) => {
    const { default: SpeedTestEngine } = await import('@cloudflare/speedtest');
    const engine = new SpeedTestEngine({
      autoStart: false,
      measurements: MEASUREMENTS[plan] as never,
      logMeasurementApiUrl: null,
      logAimApiUrl: null,
    }) as unknown as Engine;
    engineRef.current = engine;
    let failed = false;
    engine.onResultsChange = () => { if (!failed) setSummary({ ...engine.results.getSummary() }); };
    engine.onFinish = results => { if (!failed) { setSummary({ ...results.getSummary() }); setRetrying(false); setState('done'); } };
    engine.onError = (m: string) => {
      if (failed) return;
      failed = true;
      console.warn('[speed-test]', m);
      engine.pause();
      if (attempt < MAX_RETRIES && engineRef.current === engine) {
        setRetrying(true);
        setSummary({});
        window.setTimeout(() => { if (engineRef.current === engine) void runEngine(attempt + 1); }, 1000);
      } else {
        setRetrying(false); setError(t.failed); setState('idle');
      }
    };
    engine.play();
  };

  const start = async () => {
    setError(''); setSummary({}); setRetrying(false); setState('running');
    try {
      // Connection details come back as headers on a tiny test request.
      fetch('https://speed.cloudflare.com/__down?bytes=0', { cache: 'no-store' }).then(r => setMeta(parseMeta(r.headers))).catch(() => {});
      await runEngine(0);
    } catch {
      setError(t.failed); setState('idle');
    }
  };
  const stop = () => { const e = engineRef.current; engineRef.current = null; e?.pause(); setRetrying(false); setState('done'); };

  const ok = verdict(summary);
  const ms = (v?: number) => (v === undefined ? '—' : String(Math.round(v)));
  const Tile = ({ id, label, value, unit }: { id: string; label: string; value: string; unit: string }) => (
    <div className="border-2 border-border p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p data-testid={id} className="font-mono text-3xl font-black tabular-nums">{value}<span className="ml-1 text-sm font-bold text-muted-foreground">{unit}</span></p>
    </div>
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div role="radiogroup" className="flex flex-wrap items-center gap-2">
        {(['quick', 'full'] as const).map(p => (
          <Button key={p} variant={plan === p ? 'primary' : 'secondary'} aria-pressed={plan === p} disabled={state === 'running'} onClick={() => setPlan(p)}>
            {p === 'quick' ? t.quick : t.full}
          </Button>
        ))}
        <span className="text-xs text-muted-foreground">{t.dataNote(dataUsedMB(MEASUREMENTS[plan]))}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {state === 'running'
          ? <Button variant="secondary" onClick={stop}><Square className="h-4 w-4" />{t.stop}</Button>
          : <Button onClick={() => void start()}><Gauge className="h-4 w-4" />{state === 'done' ? t.again : t.start}</Button>}
        {state === 'running' && <span className="self-center text-sm font-bold">{retrying ? t.retrying : t.running}</span>}
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile id="speed-download" label={t.download} value={fmtMbps(summary.download)} unit="Mbps" />
        <Tile id="speed-upload" label={t.upload} value={fmtMbps(summary.upload)} unit="Mbps" />
        <Tile id="speed-latency" label={t.latency} value={ms(summary.latency)} unit="ms" />
        <Tile id="speed-jitter" label={t.jitter} value={ms(summary.jitter)} unit="ms" />
      </div>
      {state === 'done' && summary.download !== undefined && (
        <section className="border-2 border-border p-3 text-sm">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.goodFor}</p>
          <ul data-testid="verdict" className="flex flex-wrap gap-3">
            {([['video4k', t.video4k], ['videoCalls', t.calls], ['gaming', t.gaming]] as const).map(([k, label]) => (
              <li key={k} className={ok[k] ? 'font-bold text-green-700 dark:text-green-400' : 'text-muted-foreground line-through'}>{ok[k] ? '✓' : '✗'} {label}</li>
            ))}
          </ul>
        </section>
      )}
      {meta && (meta.ip || meta.server) && (
        <section data-testid="conn-meta" className="border-2 border-border p-3 text-sm">
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.you}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {meta.ip && <><dt className="text-muted-foreground">{t.ip}</dt><dd className="break-all font-mono">{meta.ip}</dd></>}
            {meta.asn && <><dt className="text-muted-foreground">{t.network}</dt><dd className="font-mono">{meta.asn}{meta.city ? ` · ${meta.city}` : ''}{meta.country ? `, ${meta.country}` : ''}</dd></>}
            {meta.server && <><dt className="text-muted-foreground">{t.server}</dt><dd className="font-mono">Cloudflare {meta.server}</dd></>}
          </dl>
        </section>
      )}
      <p className="text-xs text-muted-foreground">{t.privacy}</p>
    </div>
  );
}
