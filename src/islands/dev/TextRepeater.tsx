import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { TextArea } from '@/components/ui/TextArea';
import { CopyButton } from '@/components/ui/CopyButton';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { Segmented } from '@/components/ui/Segmented';
import { repeatText, repeatLength, findInvisible, INVISIBLE, MAX_CHARS } from '@/tools/dev/text-repeat.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    tab: 'Tab', repeat: 'Repeat text', blank: 'Blank characters', text: 'Text or emoji to repeat', times: 'How many times', sep: 'Between copies',
    seps: { line: 'New line', space: 'Space', none: 'Nothing', comma: 'Comma', custom: 'Your own' }, custom: 'Your own separator', number: 'Number each copy',
    result: 'Result', chars: (n: string) => `${n} characters`, tooLong: (n: string, max: string) => `That would be ${n} characters. The limit is ${max}, so lower the count.`,
    count: 'Type how many times to repeat, from 1 up.', wa: 'WhatsApp cuts a message off at 65,536 characters.',
    blankIntro: 'Copy a character that looks like nothing, for an empty message, a blank name or a gap that will not collapse.', amount: 'How many to copy',
    wide: 'Takes up space', thin: 'No width', works: 'Apps decide which blank characters they accept, and that changes. If one is refused, try the next.',
    check: 'Find hidden characters', checkPh: 'Paste text here to see if it contains invisible characters', found: 'Found', clean: 'No hidden characters found.',
  },
  id: {
    tab: 'Tab', repeat: 'Ulangi teks', blank: 'Karakter kosong', text: 'Teks atau emoji yang diulang', times: 'Berapa kali', sep: 'Di antara salinan',
    seps: { line: 'Baris baru', space: 'Spasi', none: 'Tanpa pemisah', comma: 'Koma', custom: 'Buat sendiri' }, custom: 'Pemisah buatan Anda', number: 'Beri nomor',
    result: 'Hasil', chars: (n: string) => `${n} karakter`, tooLong: (n: string, max: string) => `Hasilnya akan menjadi ${n} karakter. Batasnya ${max}, jadi kurangi jumlahnya.`,
    count: 'Ketik jumlah pengulangan, mulai dari 1.', wa: 'WhatsApp memotong pesan pada 65.536 karakter.',
    blankIntro: 'Salin karakter yang tampak kosong untuk pesan kosong, nama kosong, atau jarak yang tidak menyusut.', amount: 'Jumlah yang disalin',
    wide: 'Memakan tempat', thin: 'Tanpa lebar', works: 'Setiap aplikasi menentukan sendiri karakter kosong yang diterima, dan itu bisa berubah. Jika ditolak, coba yang berikutnya.',
    check: 'Cari karakter tersembunyi', checkPh: 'Tempel teks di sini untuk melihat apakah ada karakter tak terlihat', found: 'Ditemukan', clean: 'Tidak ada karakter tersembunyi.',
  },
};

const SEPS = { line: '\n', space: ' ', none: '', comma: ', ' } as const;
type Sep = keyof typeof SEPS | 'custom';
/** Drawing a million characters is slow; the copy and the file always hold everything. */
const PREVIEW = 20_000;

export default function TextRepeater({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [tab, setTab] = useState<'repeat' | 'blank'>('repeat');
  const [text, setText] = useState(lang === 'id' ? 'Maaf ya 🙏' : 'I am sorry 🙏');
  const [times, setTimes] = useState('100');
  const [sep, setSep] = useState<Sep>('line');
  const [custom, setCustom] = useState(' ❤ ');
  const [numbered, setNumbered] = useState(false);
  const [amount, setAmount] = useState(1);
  const [probe, setProbe] = useState('');

  const n = /^\d+$/.test(times.trim()) ? Number(times) : 0;
  const between = sep === 'custom' ? custom : SEPS[sep];
  const out = useMemo(() => repeatText(text, n, between, numbered), [text, n, between, numbered]);
  const hidden = useMemo(() => findInvisible(probe), [probe]);
  const nf = (x: number) => x.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
  const field = 'w-full border-2 border-border bg-muted p-2 text-sm';

  return (
    <div className="space-y-5">
      <Segmented label={t.tab} value={tab} onChange={setTab} options={[{ value: 'repeat', label: t.repeat }, { value: 'blank', label: t.blank }]} />

      {tab === 'repeat' && (
        <>
          <TextArea label={t.text} aria-label={t.text} value={text} onChange={e => setText(e.target.value)} monospace={false} className="!min-h-[5rem]" />
          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <label className="space-y-1"><span className="block font-semibold">{t.times}</span>
              <input value={times} onChange={e => setTimes(e.target.value)} inputMode="numeric" className={field} />
            </label>
            <label className="space-y-1"><span className="block font-semibold">{t.sep}</span>
              <select value={sep} onChange={e => setSep(e.target.value as Sep)} className={field}>
                {(['line', 'space', 'none', 'comma', 'custom'] as Sep[]).map(s => <option key={s} value={s}>{t.seps[s]}</option>)}
              </select>
            </label>
            {sep === 'custom' && <label className="space-y-1"><span className="block font-semibold">{t.custom}</span><input value={custom} onChange={e => setCustom(e.target.value)} className={field} /></label>}
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={numbered} onChange={e => setNumbered(e.target.checked)} className="h-4 w-4 accent-accent" />{t.number}</label>
          {n < 1 && <Alert variant="error">{t.count}</Alert>}
          {out === null && <Alert variant="error">{t.tooLong(nf(repeatLength(text, n, between, numbered)), nf(MAX_CHARS))}</Alert>}
          {!!out && (
            <section className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-black uppercase tracking-wide">{t.result}</h2>
                <span data-testid="count" className="text-sm text-muted-foreground">{t.chars(nf(out.length))}</span>
              </div>
              <div data-testid="result" className="max-h-72 overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-muted p-3 text-sm">{out.length > PREVIEW ? `${out.slice(0, PREVIEW)}…` : out}</div>
              <div className="flex flex-wrap gap-2"><CopyButton value={out} /><DownloadTextButton text={out} filename="repeated-text.txt" /></div>
              {out.length > 65_536 && <p className="text-xs text-muted-foreground">{t.wa}</p>}
            </section>
          )}
        </>
      )}

      {tab === 'blank' && (
        <>
          <p className="text-sm">{t.blankIntro}</p>
          <label className="block max-w-[12rem] space-y-1 text-sm"><span className="block font-semibold">{t.amount}</span>
            <select value={amount} onChange={e => setAmount(+e.target.value)} className={field}>{[1, 5, 10, 50, 100].map(a => <option key={a}>{a}</option>)}</select>
          </label>
          <ul data-testid="blanks" className="grid gap-2 sm:grid-cols-2">
            {INVISIBLE.map(c => (
              <li key={c.code} data-code={c.code} className="flex items-center justify-between gap-2 border-2 border-border bg-muted p-3 text-sm">
                <span className="min-w-0"><b className="block">{c.name}</b><span className="text-muted-foreground">{c.code} · {c.wide ? t.wide : t.thin}</span></span>
                <CopyButton value={c.char.repeat(amount)} />
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{t.works}</p>
          <section className="space-y-2">
            <TextArea label={t.check} aria-label={t.check} value={probe} onChange={e => setProbe(e.target.value)} placeholder={t.checkPh} monospace={false} className="!min-h-[5rem]" />
            {probe && <p data-testid="hidden" className="text-sm font-semibold">{hidden.length ? `${t.found}: ${hidden.map(h => `${INVISIBLE.find(c => c.code === h.code)?.name ?? ''} ${h.code} × ${h.count}`.trim()).join(', ')}` : t.clean}</p>}
          </section>
        </>
      )}
    </div>
  );
}
