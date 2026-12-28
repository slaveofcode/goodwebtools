import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { CopyButton } from '@/components/ui/CopyButton';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { LoadFileButton } from '@/components/ui/LoadFileButton';
import { TextArea } from '@/components/ui/TextArea';
import { Segmented } from '@/components/ui/Segmented';
import { jsonToCode, TARGETS, type Target } from '@/tools/dev/json-to-code.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    input: 'JSON sample', load: 'Load .json file', target: 'Language', root: 'Name of the main type', style: 'Written as', result: 'Result', invalid: (m: string) => `This is not valid JSON: ${m}`, empty: 'Paste a JSON sample to get its types.',
    fixed: 'The JSON had comments, trailing commas or line breaks in strings. They were handled for you.',
    note: 'Types come only from your sample. Give a list with several items, so that keys that are sometimes missing become optional and null is noticed. A number written without a decimal point is read as a whole number.',
    hint: { typescript: '', go: 'Values of mixed types become any. Optional and null values are pointers.', python: 'A dataclass does not turn nested dictionaries into objects by itself. Use Pydantic if you want that. Needs Python 3.10 or later.', pydantic: 'For Pydantic 2 and Python 3.10 or later. Load an object with model_validate, or a list with TypeAdapter.', rust: 'Needs the serde (with derive) and serde_json crates.', kotlin: 'Needs the kotlinx.serialization plugin.', csharp: 'For System.Text.Json and C# 11 or later.' } as Record<Target, string>,
  },
  id: {
    input: 'Contoh JSON', load: 'Muat berkas .json', target: 'Bahasa', root: 'Nama tipe utama', style: 'Ditulis sebagai', result: 'Hasil', invalid: (m: string) => `Ini bukan JSON yang valid: ${m}`, empty: 'Tempel contoh JSON untuk mendapatkan tipenya.',
    fixed: 'JSON ini berisi komentar, koma di akhir, atau baris baru di dalam string. Semuanya sudah ditangani.',
    note: 'Tipe hanya berasal dari contoh Anda. Berikan daftar dengan beberapa item agar key yang kadang tidak ada menjadi opsional dan null dikenali. Angka tanpa titik desimal dibaca sebagai bilangan bulat.',
    hint: { typescript: '', go: 'Nilai dengan tipe campuran menjadi any. Nilai opsional dan null menjadi pointer.', python: 'Dataclass tidak otomatis mengubah dictionary bersarang menjadi objek. Pakai Pydantic jika Anda membutuhkannya. Perlu Python 3.10 atau lebih baru.', pydantic: 'Untuk Pydantic 2 dan Python 3.10 atau lebih baru. Muat objek dengan model_validate, atau daftar dengan TypeAdapter.', rust: 'Perlu crate serde (dengan derive) dan serde_json.', kotlin: 'Perlu plugin kotlinx.serialization.', csharp: 'Untuk System.Text.Json dan C# 11 atau lebih baru.' } as Record<Target, string>,
  },
};

const SAMPLE = `[
  { "id": 1, "name": "Ani", "email": null, "address": { "city": "Solo" }, "tags": ["new"] },
  { "id": 2, "name": "Budi", "email": "budi@example.com", "address": { "city": "Bogor", "zip": "16111" }, "score": 8.5, "tags": [] }
]`;

export default function JsonToCode({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [input, setInput] = useState(SAMPLE);
  const [target, setTarget] = useState<Target>('typescript');
  const [root, setRoot] = useState('User');
  const [style, setStyle] = useState<'interface' | 'type'>('interface');

  const out = useMemo(() => {
    if (!input.trim()) return null;
    try { return jsonToCode(input, { target, root, style }); } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  }, [input, target, root, style]);
  const ext = TARGETS.find(x => x.id === target)!.ext;
  const field = 'w-full border-2 border-border bg-muted p-2 text-sm';

  return (
    <div className="space-y-5">
      <Segmented label={t.target} value={target} onChange={setTarget} options={TARGETS.map(x => ({ value: x.id, label: x.name }))} />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="min-w-0 space-y-3">
          <TextArea label={t.input} aria-label={t.input} value={input} onChange={e => setInput(e.target.value)} rows={16} />
          <LoadFileButton onLoad={text => setInput(text)} accept=".json,application/json,.txt,text/plain" label={t.load} />
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <label className="space-y-1"><span className="block font-semibold">{t.root}</span><input value={root} onChange={e => setRoot(e.target.value)} spellCheck={false} className={field} /></label>
            {target === 'typescript' && (
              <label className="space-y-1"><span className="block font-semibold">{t.style}</span>
                <select value={style} onChange={e => setStyle(e.target.value as typeof style)} className={field}><option>interface</option><option>type</option></select>
              </label>
            )}
          </div>
        </section>
        <section className="min-w-0 space-y-3">
          <h2 className="text-sm font-black uppercase tracking-wide">{t.result}</h2>
          {!out && <p className="text-sm font-semibold">{t.empty}</p>}
          {out && 'error' in out && <Alert variant="error">{t.invalid(out.error)}</Alert>}
          {out && 'code' in out && (
            <>
              <div data-testid="code"><CodeBlock code={out.code} /></div>
              <div className="flex flex-wrap gap-2"><CopyButton value={out.code} /><DownloadTextButton text={out.code} filename={`types.${ext}`} /></div>
              {out.fixes.length > 0 && <p className="text-sm font-semibold">{t.fixed}</p>}
              {t.hint[target] && <p className="text-sm">{t.hint[target]}</p>}
            </>
          )}
        </section>
      </div>
      <p className="text-sm text-muted-foreground">{t.note}</p>
    </div>
  );
}
