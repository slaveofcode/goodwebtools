import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, Plus, Subtitles, X } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { Alert } from '@/components/ui/Alert';
import { parseSubtitles, toSrt, type Cue } from '@/tools/media/subtitle.lib';
import { ffmpegOverlay, mbOverlay, type Ctx2D, type OverlayFont } from '@/tools/media/video-overlay.lib';
import { DEFAULT_SUB_STYLE, activeText, decodeSubtitleBytes, drawSubtitles, usableCues, type SubStyle } from '@/tools/media/video-subtitle.lib';
import { JobButtons, MediaJobOutput, PickFileButton, VIDEO_ACCEPT, extOf, useMediaJob, useObjectUrl } from './media-job';
import { OverlayPreview, TimeField, type PreviewInfo } from './OverlayPreview';
import { localizePath, type Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; lines: string; load: string; paste: string; pasteHint: string; use: string; badFile: string; count: (n: number) => string; more: (n: number) => string;
  add: string; start: string; end: string; text: string; remove: string; empty: string; save: string; look: string; size: string; position: string; top: string; middle: string; bottom: string;
  font: string; fonts: Record<OverlayFont, string>; color: string; outline: string; outlineColor: string; box: string; run: string; working: string; failed: string; another: string;
  links: string; editor: string; voice: string; captions: string; sample: string;
}> = {
  en: {
    intro: 'Burn subtitles into a video so they show everywhere — WhatsApp, Instagram, TV. Load an SRT or VTT file or type the lines yourself, style them and watch the result live. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop a video, or click to choose', lines: 'Subtitles', load: 'Load .srt / .vtt', paste: 'Paste subtitles', pasteHint: 'Paste SRT or VTT text here', use: 'Use this text',
    badFile: 'No subtitles were found in this text. It should look like an SRT or VTT file, with lines such as 00:00:01,000 --> 00:00:04,000.',
    count: n => `${n} ${n === 1 ? 'line' : 'lines'}`, more: n => `…and ${n} more. They are all burned in; edit them in the Subtitle Editor.`,
    add: 'Add a line at this moment', start: 'Start', end: 'End', text: 'Text', remove: 'Remove', empty: 'No lines yet. Load a file, or move to a moment in the video and add a line.', save: 'Save as .srt',
    look: 'Style', size: 'Size', position: 'Height on the screen', top: 'Top', middle: 'Middle', bottom: 'Bottom', font: 'Font', fonts: { sans: 'Plain (Arial)', serif: 'Serif (Georgia)', bold: 'Heavy (Impact)', mono: 'Typewriter' },
    color: 'Text colour', outline: 'Outline', outlineColor: 'Outline colour', box: 'Dark box behind the text', run: 'Burn in subtitles', working: 'Adding subtitles…', failed: 'Could not add subtitles to this video.', another: 'Choose another video',
    links: 'Need the subtitles first?', editor: 'Edit or shift an SRT file', voice: 'Turn speech into subtitles', captions: 'Live captions', sample: 'New subtitle',
  },
  id: {
    intro: 'Tempelkan subtitle permanen ke video agar tampil di mana saja — WhatsApp, Instagram, TV. Muat file SRT atau VTT, atau ketik sendiri barisnya, atur gayanya, dan lihat hasilnya langsung. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan video, atau klik untuk memilih', lines: 'Subtitle', load: 'Muat .srt / .vtt', paste: 'Tempel subtitle', pasteHint: 'Tempel teks SRT atau VTT di sini', use: 'Pakai teks ini',
    badFile: 'Tidak ada subtitle di teks ini. Bentuknya harus seperti file SRT atau VTT, dengan baris seperti 00:00:01,000 --> 00:00:04,000.',
    count: n => `${n} baris`, more: n => `…dan ${n} baris lagi. Semuanya ikut ditempelkan; edit di Editor Subtitle.`,
    add: 'Tambah baris di momen ini', start: 'Mulai', end: 'Selesai', text: 'Teks', remove: 'Hapus', empty: 'Belum ada baris. Muat file, atau pindah ke suatu momen di video lalu tambahkan baris.', save: 'Simpan sebagai .srt',
    look: 'Gaya', size: 'Ukuran', position: 'Tinggi di layar', top: 'Atas', middle: 'Tengah', bottom: 'Bawah', font: 'Font', fonts: { sans: 'Polos (Arial)', serif: 'Serif (Georgia)', bold: 'Tebal (Impact)', mono: 'Mesin ketik' },
    color: 'Warna teks', outline: 'Garis tepi', outlineColor: 'Warna garis tepi', box: 'Kotak gelap di belakang teks', run: 'Tempelkan subtitle', working: 'Menambahkan subtitle…', failed: 'Subtitle tidak bisa ditambahkan ke video ini.', another: 'Pilih video lain',
    links: 'Belum punya subtitle?', editor: 'Edit atau geser waktu file SRT', voice: 'Ubah ucapan jadi subtitle', captions: 'Teks langsung', sample: 'Subtitle baru',
  },
};

const DRAFT = 'gwt-video-subtitle';
const SHOWN = 100;
interface Row extends Cue { id: number }
let nextId = 1;
const rows = (cues: Cue[]): Row[] => cues.map(c => ({ ...c, id: nextId++ }));

export default function VideoSubtitle({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [cues, setCues] = useState<Row[]>([]);
  const [style, setStyle] = useState<SubStyle>(DEFAULT_SUB_STYLE);
  const [info, setInfo] = useState<PreviewInfo | null>(null);
  const [pasting, setPasting] = useState(false);
  const [paste, setPaste] = useState('');
  const url = useObjectUrl(file);
  const timeRef = useRef<number | null>(0);
  const loaded = useRef(false);
  const focusId = useRef(0);
  const job = useMediaJob(lang, t.failed);
  const { clear } = job;
  const [badText, setBadText] = useState(false);

  // Typed lines survive a reload.
  useEffect(() => {
    try {
      const saved = parseSubtitles(localStorage.getItem(DRAFT) ?? '');
      if (saved.length) setCues(rows(saved));
    } catch { /* storage blocked */ }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try { if (cues.length) localStorage.setItem(DRAFT, toSrt(cues)); else localStorage.removeItem(DRAFT); } catch { /* full or blocked */ }
  }, [cues]);

  const shown = useMemo(() => usableCues(cues), [cues]);
  useEffect(() => { clear(); }, [file, shown, style, clear]);
  const draw = useCallback((ctx: Ctx2D, w: number, h: number, time: number) => drawSubtitles(ctx, w, h, activeText(shown, time), style), [shown, style]);
  const set = (p: Partial<SubStyle>) => setStyle(s => ({ ...s, ...p }));
  const edit = (id: number, p: Partial<Cue>) => setCues(c => c.map(x => (x.id === id ? { ...x, ...p } : x)));

  const applyText = (text: string) => {
    const found = parseSubtitles(text.replace(/\r\n?/g, '\n'));
    if (!found.length) { setBadText(true); return; }
    setBadText(false); setCues(rows(found)); setPasting(false); setPaste('');
  };
  const addLine = () => {
    const start = Math.round((timeRef.current ?? 0) * 100) / 100;
    const row = { id: nextId++, start, end: start + 3, text: '' };
    focusId.current = row.id;
    setCues(c => [...c, row].sort((a, b) => a.start - b.start));
  };

  const run = () => {
    if (!file || !info) return;
    void job.run({
      job: { kind: 'overlay', inputExt: extOf(file), needVideo: 'avc', needAudio: 'copy' }, file, name: `${file.name.replace(/\.[^.]+$/, '') || 'video'}-subtitled.mp4`,
      fast: (p, s) => mbOverlay(file, draw, p, s),
      slow: p => ffmpegOverlay(file, info, shown, draw, p),
    });
  };

  const label = 'text-xs font-bold uppercase tracking-wide text-muted-foreground';
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {!file ? (
        <Dropzone onDrop={f => { if (f[0]) { setFile(f[0]); setInfo(null); } }} multiple={false} accept={VIDEO_ACCEPT}><p className="text-sm font-bold">{t.drop}</p></Dropzone>
      ) : url && (
        <OverlayPreview file={file} url={url} lang={lang} draw={draw} stillTime={shown[0]?.start ?? 0} onInfo={setInfo} timeRef={timeRef} />
      )}

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className={`${label} mr-auto`}>{t.lines} {cues.length > 0 && <span data-testid="cue-count">({t.count(cues.length)})</span>}</h2>
          <PickFileButton icon={<FileUp className="h-4 w-4" />} accept=".srt,.vtt,.txt,text/vtt" label={t.load} onFile={async f => applyText(decodeSubtitleBytes(new Uint8Array(await f.arrayBuffer())))} />
          <Button variant="secondary" aria-expanded={pasting} onClick={() => setPasting(p => !p)}>{t.paste}</Button>
        </div>
        {pasting && (
          <div className="space-y-2">
            <textarea value={paste} onChange={e => setPaste(e.target.value)} rows={6} aria-label={t.pasteHint} placeholder={'1\n00:00:01,000 --> 00:00:04,000\n…'} className="w-full border-2 border-border bg-muted p-2 font-mono text-sm" />
            <Button variant="secondary" onClick={() => applyText(paste)} disabled={!paste.trim()}>{t.use}</Button>
          </div>
        )}
        {badText && <Alert variant="error">{t.badFile}</Alert>}
        {cues.length === 0 ? <p className="text-sm text-muted-foreground">{t.empty}</p> : (
          <ol data-testid="cue-list" className="max-h-80 space-y-2 overflow-y-auto border-2 border-border p-2">
            {cues.slice(0, SHOWN).map((c, i) => (
              <li key={c.id} className="flex flex-wrap items-start gap-2">
                <TimeField label={`${t.start} ${i + 1}`} value={c.start} onChange={n => n !== null && edit(c.id, { start: n, ...(c.end <= n ? { end: n + 3 } : {}) })} className="w-20" />
                <TimeField label={`${t.end} ${i + 1}`} value={c.end} onChange={n => n !== null && edit(c.id, { end: n })} className={`w-20 ${c.end <= c.start ? 'border-red-600' : ''}`} />
                <textarea rows={2} value={c.text} aria-label={`${t.text} ${i + 1}`} placeholder={t.sample} ref={el => { if (el && focusId.current === c.id) { focusId.current = 0; el.focus(); } }}
                  onChange={e => edit(c.id, { text: e.target.value })} className="order-last min-w-0 basis-full border-2 sm:order-none sm:flex-1 sm:basis-0 border-border bg-muted p-2 text-sm" />
                <Button variant="ghost" className="ml-auto px-2" aria-label={`${t.remove} ${i + 1}`} onClick={() => setCues(x => x.filter(y => y.id !== c.id))}><X className="h-4 w-4" /></Button>
              </li>
            ))}
            {cues.length > SHOWN && <li className="text-sm text-muted-foreground">{t.more(cues.length - SHOWN)}</li>}
          </ol>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={addLine} disabled={!file}><Plus className="h-4 w-4" />{t.add}</Button>
          {shown.length > 0 && <DownloadTextButton text={toSrt(shown)} filename="subtitles.srt" mime="application/x-subrip" label={t.save} />}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className={label}>{t.look}</h2>
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <label className="block space-y-1"><span className="font-semibold">{t.size}: {style.size}%</span>
            <input type="range" min={3} max={15} step={0.5} value={style.size} onChange={e => set({ size: Number(e.target.value) })} className="w-full accent-accent" /></label>
          <label className="block space-y-1"><span className="font-semibold">{t.position}</span>
            <input type="range" min={0} max={1} step={0.01} value={style.position} onChange={e => set({ position: Number(e.target.value) })} className="w-full accent-accent" /></label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            {([['top', 0], ['middle', 0.5], ['bottom', 1]] as const).map(([k, v]) => (
              <Button key={k} variant={style.position === v ? 'primary' : 'secondary'} className="px-3" aria-pressed={style.position === v} onClick={() => set({ position: v })}>{t[k]}</Button>
            ))}
          </div>
          <label className="block space-y-1"><span className="font-semibold">{t.font}</span>
            <select value={style.font} onChange={e => set({ font: e.target.value as OverlayFont })} className="w-full border-2 border-border bg-muted p-2">
              {(Object.keys(t.fonts) as OverlayFont[]).map(f => <option key={f} value={f}>{t.fonts[f]}</option>)}
            </select></label>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-2"><input type="color" value={style.color} onChange={e => set({ color: e.target.value })} className="h-8 w-10 border-2 border-border" />{t.color}</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={style.outlineOn} onChange={e => set({ outlineOn: e.target.checked })} />{t.outline}</label>
            {style.outlineOn && <label className="flex items-center gap-2"><input type="color" value={style.outline} onChange={e => set({ outline: e.target.value })} className="h-8 w-10 border-2 border-border" />{t.outlineColor}</label>}
            <label className="flex items-center gap-2"><input type="checkbox" checked={style.box} onChange={e => set({ box: e.target.checked })} />{t.box}</label>
          </div>
        </div>
      </section>

      <JobButtons job={job} lang={lang} onRun={run} disabled={!file || !info || !shown.length} icon={<Subtitles className="h-4 w-4" />} label={t.run}>
        {file && !job.busy && <Button variant="ghost" onClick={() => { setFile(null); setInfo(null); }}>{t.another}</Button>}
      </JobButtons>
      <MediaJobOutput job={job} lang={lang} working={t.working} kind="video" />
      <p className="text-sm text-muted-foreground">{t.links}{' '}
        {([['voice-to-text', t.voice], ['subtitle-editor', t.editor], ['live-captions', t.captions]] as const).map(([id, l], i) => (
          <span key={id}>{i > 0 && ' · '}<a href={localizePath(`/tools/${id}`, lang)} className="underline">{l}</a></span>
        ))}
      </p>
    </div>
  );
}
