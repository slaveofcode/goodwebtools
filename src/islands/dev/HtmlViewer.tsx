import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { LoadFileButton } from '@/components/ui/LoadFileButton';
import { Segmented } from '@/components/ui/Segmented';
import MonacoEditor from '@/islands/playground/MonacoEditor';
import { useStored } from '@/hooks/useStored';
import { buildPreview, combine, splitDocument, type Parts, type PreviewMessage } from '@/tools/dev/html-preview.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    editor: 'Editor', auto: 'Run while I type', run: 'Run', load: 'Load .html file', width: 'Preview width', full: 'Full', tablet: 'Tablet 768', phone: 'Phone 375', preview: 'Preview', console: 'Console', clear: 'Clear', none: 'Messages from console.log and errors appear here.', sample: 'Load the example', empty: 'Clear all',
    stuck: 'The last run did not finish, perhaps because of an endless loop. Nothing was started this time. Fix the code, then press Run.', hint: 'Files with <style> and <script> blocks are split over the three editors.',
    note: 'The preview runs in a closed-off frame. It cannot read this site, your cookies or saved data, and storage such as localStorage is off. Your code stays on this device, but images, fonts and scripts that it names are loaded from the internet.',
  },
  id: {
    editor: 'Editor', auto: 'Jalankan saat mengetik', run: 'Jalankan', load: 'Muat berkas .html', width: 'Lebar pratinjau', full: 'Penuh', tablet: 'Tablet 768', phone: 'HP 375', preview: 'Pratinjau', console: 'Konsol', clear: 'Bersihkan', none: 'Pesan dari console.log dan error muncul di sini.', sample: 'Muat contoh', empty: 'Kosongkan semua',
    stuck: 'Proses terakhir tidak selesai, mungkin karena perulangan tanpa akhir. Kali ini tidak ada yang dijalankan. Perbaiki kodenya, lalu tekan Jalankan.', hint: 'Berkas yang berisi blok <style> dan <script> dibagi ke tiga editor.',
    note: 'Pratinjau berjalan dalam bingkai terisolasi. Isinya tidak bisa membaca situs ini, cookie, atau data tersimpan Anda, dan penyimpanan seperti localStorage dimatikan. Kode Anda tetap di perangkat ini, tetapi gambar, font, dan skrip yang disebut di dalamnya dimuat dari internet.',
  },
};

const sample = (lang: Lang): Parts => ({
  html: `<h1>${lang === 'id' ? 'Halo!' : 'Hello!'}</h1>\n<button id="b">${lang === 'id' ? 'Klik saya' : 'Click me'}</button>\n<p id="n">0</p>`,
  css: 'body { font-family: sans-serif; padding: 1rem; }\nbutton { padding: .5rem 1rem; }',
  js: "let n = 0;\ndocument.querySelector('#b').onclick = () => {\n  document.querySelector('#n').textContent = ++n;\n  console.log('n =', n);\n};",
});
const isParts = (v: unknown): v is Parts => !!v && ['html', 'css', 'js'].every(k => typeof (v as Record<string, unknown>)[k] === 'string');
const NAMES = { html: 'HTML', css: 'CSS', js: 'JavaScript' };
const LANGUAGE = { html: 'html', css: 'css', js: 'javascript' };
/** Set while a run is starting; still there after a reload when the run froze the page. */
const RUNNING = 'gwt:html-viewer-running';

interface Line { level: PreviewMessage['level']; text: string; where?: string }

export default function HtmlViewer({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const example = useMemo(() => sample(lang), [lang]);
  const [parts, setParts] = useStored<Parts>('gwt:html-viewer', example, isParts);
  const [tab, setTab] = useState<keyof Parts>('html');
  const [auto, setAuto] = useState(false); // decided below, once we know how the last visit ended
  const [width, setWidth] = useState<'full' | 'tablet' | 'phone'>('full');
  const [frame, setFrame] = useState<{ doc: string; id: number } | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [stuck, setStuck] = useState(false);
  const [rich, setRich] = useState(false);
  const ref = useRef<HTMLIFrameElement>(null);
  const current = useRef<{ token: string; locate: ReturnType<typeof buildPreview>['locate'] } | null>(null);

  const run = useCallback((p: Parts) => {
    const token = crypto.randomUUID?.() ?? String(Math.random());
    const built = buildPreview(p, token);
    current.current = { token, locate: built.locate };
    try { localStorage.setItem(RUNNING, '1'); } catch { /* no storage */ }
    setLines([]);
    setStuck(false);
    setFrame(f => ({ doc: built.doc, id: (f?.id ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    // The full editor needs a mouse and room; phones get a plain text box. So does
    // everyone until it has loaded, and it never replaces a box being typed in.
    if (matchMedia('(pointer: fine) and (min-width: 768px)').matches) {
      import('@/islands/playground/monaco-setup').then(() => { if (document.activeElement?.tagName !== 'TEXTAREA') setRich(true); }).catch(() => { /* the plain box works too */ });
    }
    let froze = false;
    try { froze = !!localStorage.getItem(RUNNING); } catch { /* no storage */ }
    setStuck(froze);
    setAuto(!froze);
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (!auto) return;
    const id = setTimeout(() => run(parts), first.current ? 100 : 500);
    first.current = false;
    return () => clearTimeout(id);
  }, [parts, auto, run]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const m = e.data as PreviewMessage | null;
      if (!ref.current || e.source !== ref.current.contentWindow || !m || m.token !== current.current?.token) return;
      if (m.level === 'clear') { setLines([]); return; }
      const spot = typeof m.line === 'number' ? current.current.locate(m.line) : null;
      setLines(old => [...old.slice(-299), { level: m.level, text: String(m.text), where: spot ? `${NAMES[spot.part]}:${spot.line}` : undefined }]);
    };
    addEventListener('message', onMessage);
    return () => removeEventListener('message', onMessage);
  }, []);

  const edit = (value: string) => setParts(p => ({ ...p, [tab]: value }));
  const file = combine(parts, 'Preview');
  const h2 = 'text-sm font-black uppercase tracking-wide';
  const link = 'text-sm font-bold underline';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button onClick={() => run(parts)}><Play className="h-4 w-4" />{t.run}</Button>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} className="h-4 w-4 accent-accent" />{t.auto}</label>
        <button type="button" className={link} onClick={() => setParts(example)}>{t.sample}</button>
        <button type="button" className={link} onClick={() => setParts({ html: '', css: '', js: '' })}>{t.empty}</button>
      </div>
      {stuck && <Alert variant="error">{t.stuck}</Alert>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="min-w-0 space-y-2">
          <Segmented label={t.editor} value={tab} onChange={setTab} options={(['html', 'css', 'js'] as const).map(v => ({ value: v, label: NAMES[v] }))} />
          {rich
            ? <MonacoEditor key={tab} value={parts[tab]} language={LANGUAGE[tab]} onChange={edit} height="28rem" options={{ minimap: { enabled: false }, wordWrap: 'on', ariaLabel: NAMES[tab] }} />
            : <textarea aria-label={NAMES[tab]} value={parts[tab]} onChange={e => edit(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" rows={14} className="block w-full border-2 border-border bg-background p-3 font-mono text-sm" />}
          <LoadFileButton onLoad={text => { setParts(splitDocument(text)); setTab('html'); }} accept=".html,.htm,text/html" label={t.load} />
          <p className="text-xs text-muted-foreground">{t.hint}</p>
        </section>

        <section className="min-w-0 space-y-2">
          <Segmented label={t.width} value={width} onChange={setWidth} options={[{ value: 'full', label: t.full }, { value: 'tablet', label: t.tablet }, { value: 'phone', label: t.phone }]} />
          <div className="overflow-x-auto border-2 border-border bg-white">
            {frame
              ? <iframe key={frame.id} ref={ref} title={t.preview} srcDoc={frame.doc} sandbox="allow-scripts" onLoad={() => { try { localStorage.removeItem(RUNNING); } catch { /* no storage */ } }}
                  className={`block h-[28rem] ${width === 'full' ? 'w-full' : 'mx-auto border-x border-border'}`} style={width === 'full' ? undefined : { width: width === 'tablet' ? 768 : 375, maxWidth: 'none' }} />
              : <div className="h-[28rem]" />}
          </div>
          <div className="flex items-center justify-between"><h2 className={h2}>{t.console}</h2>{lines.length > 0 && <button type="button" className={link} onClick={() => setLines([])}>{t.clear}</button>}</div>
          <div data-testid="console" role="log" className="max-h-56 min-h-[4rem] overflow-y-auto border-2 border-border bg-muted p-2 font-mono text-xs">
            {!lines.length && <p className="text-muted-foreground">{t.none}</p>}
            {lines.map((l, i) => (
              <p key={i} data-level={l.level} className={`whitespace-pre-wrap break-words border-b border-border/20 py-0.5 ${l.level === 'error' ? 'font-bold text-red-700 dark:text-red-400' : l.level === 'warn' ? 'text-amber-700 dark:text-amber-400' : ''}`}>
                {l.where && <span className="float-right pl-2 font-normal">{l.where}</span>}{l.text}
              </p>
            ))}
          </div>
        </section>
      </div>
      <div className="flex flex-wrap gap-2"><CopyButton value={file} /><DownloadTextButton text={file} filename="page.html" mime="text/html;charset=utf-8" /></div>
      <p className="text-sm text-muted-foreground">{t.note}</p>
    </div>
  );
}
