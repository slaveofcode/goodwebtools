import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { Segmented } from '@/components/ui/Segmented';
import { fits, nameUsernames, PLATFORMS, randomNames, wordUsernames, type Gender, type NameLang } from '@/tools/dev/username.lib';
import type { Lang } from '@/i18n/config';

type Tab = 'words' | 'mine' | 'people';

const TR = {
  en: {
    tab: 'What to make', words: 'Random username', mine: 'From my name', people: 'Random person name', lang: 'Words', nameLang: 'Names', en: 'English', idn: 'Indonesian',
    include: 'Must contain (optional)', sep: 'Between words', none: 'Nothing', digits: 'Digits at the end', max: 'Longest length', name: 'Your name', namePh: 'e.g. Citra Lestari',
    gender: 'Gender', any: 'Any', male: 'Male', female: 'Female', count: 'How many', again: 'Make new ones', copyAll: 'Copy all', copy: (u: string) => `Copy ${u}`,
    fits: 'Fits', few: 'Only a few names fit these settings. Allow a longer length or fewer digits.', needName: 'Type a name with at least one letter.',
    note: 'Platform names show that the length and characters are allowed, as far as we know (December 2026). Whether a username is still free can only be checked in the app itself.',
    people2: 'These names are put together at random. Any match with a real person is a coincidence.',
  },
  id: {
    tab: 'Yang dibuat', words: 'Username acak', mine: 'Dari nama saya', people: 'Nama orang acak', lang: 'Kata', nameLang: 'Nama', en: 'Inggris', idn: 'Indonesia',
    include: 'Harus mengandung (opsional)', sep: 'Di antara kata', none: 'Tanpa pemisah', digits: 'Angka di akhir', max: 'Panjang maksimal', name: 'Nama Anda', namePh: 'mis. Citra Lestari',
    gender: 'Jenis kelamin', any: 'Semua', male: 'Laki-laki', female: 'Perempuan', count: 'Jumlah', again: 'Buat yang baru', copyAll: 'Salin semua', copy: (u: string) => `Salin ${u}`,
    fits: 'Cocok', few: 'Hanya sedikit nama yang cocok dengan pengaturan ini. Perbolehkan lebih panjang atau kurangi angkanya.', needName: 'Ketik nama dengan minimal satu huruf.',
    note: 'Nama platform berarti panjang dan karakternya diperbolehkan, sejauh yang kami ketahui (Desember 2026). Apakah username masih tersedia hanya bisa dicek di aplikasinya.',
    people2: 'Nama-nama ini disusun secara acak. Kesamaan dengan orang sungguhan hanyalah kebetulan.',
  },
};

const PLATFORM_NAME = Object.fromEntries(PLATFORMS.map(p => [p.id, p.name]));

export default function UsernameGenerator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [tab, setTab] = useState<Tab>('words');
  const [words, setWords] = useState<NameLang>(lang);
  const [include, setInclude] = useState('');
  const [separator, setSeparator] = useState('');
  const [digits, setDigits] = useState(2);
  const [maxLength, setMaxLength] = useState(20);
  const [name, setName] = useState('');
  const [gender, setGender] = useState<Gender>('any');
  const [count, setCount] = useState(12);
  const [list, setList] = useState<string[]>([]);
  const [copied, setCopied] = useState('');

  const make = useCallback(() => {
    setCopied('');
    setList(tab === 'words' ? wordUsernames({ lang: words, count, separator, digits, maxLength, include })
      : tab === 'mine' ? nameUsernames(name, count) : randomNames({ lang: words, gender, count }));
  }, [tab, words, count, separator, digits, maxLength, include, name, gender]);
  useEffect(make, [make]); // random, so only after hydration

  const copy = async (u: string) => { try { await navigator.clipboard.writeText(u); setCopied(u); } catch { /* the text can still be selected */ } };
  const field = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm';
  const select = (label: string, value: string | number, set: (v: string) => void, options: [string | number, string][]) => (
    <label className="min-w-0 space-y-1 text-sm"><span className="block font-semibold">{label}</span>
      <select value={value} onChange={e => set(e.target.value)} className={field}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </label>
  );
  const nums = (a: number[]): [number, string][] => a.map(n => [n, String(n)]);

  return (
    <div className="space-y-5">
      <Segmented label={t.tab} value={tab} onChange={setTab} options={(['words', 'mine', 'people'] as Tab[]).map(v => ({ value: v, label: t[v] }))} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {tab === 'mine' && (
          <label className="col-span-2 space-y-1 text-sm"><span className="block font-semibold">{t.name}</span>
            <input value={name} onChange={e => setName(e.target.value)} placeholder={t.namePh} autoComplete="off" className={field} />
          </label>
        )}
        {tab !== 'mine' && select(tab === 'words' ? t.lang : t.nameLang, words, v => setWords(v as NameLang), [['id', t.idn], ['en', t.en]])}
        {tab === 'people' && select(t.gender, gender, v => setGender(v as Gender), [['any', t.any], ['male', t.male], ['female', t.female]])}
        {tab === 'words' && (
          <>
            <label className="min-w-0 space-y-1 text-sm"><span className="block font-semibold">{t.include}</span><input value={include} onChange={e => setInclude(e.target.value)} autoComplete="off" className={field} /></label>
            {select(t.sep, separator, setSeparator, [['', t.none], ['_', '_'], ['.', '.']])}
            {select(t.digits, digits, v => setDigits(+v), nums([0, 1, 2, 3, 4]))}
            {select(t.max, maxLength, v => setMaxLength(+v), nums([10, 12, 15, 20, 24, 30]))}
          </>
        )}
        {select(t.count, count, v => setCount(+v), nums(tab === 'people' ? [12, 25, 50, 100, 500] : [12, 25, 50, 100]))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={make}><RefreshCw className="h-4 w-4" />{t.again}</Button>
        <CopyButton value={list.join('\n')} label={t.copyAll} />
      </div>

      {tab === 'mine' && !list.length && <p className="text-sm font-semibold">{t.needName}</p>}
      {tab === 'words' && list.length < count && <p className="text-sm font-semibold">{t.few}</p>}
      <ul data-testid="names" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((u, i) => (
          <li key={`${u}-${i}`} className="flex items-center justify-between gap-2 border-2 border-border bg-muted p-3">
            <span className="min-w-0">
              <b data-testid="name" className="block break-all">{u}</b>
              {tab !== 'people' && <span className="block text-xs text-muted-foreground">{t.fits}: {fits(u).map(id => PLATFORM_NAME[id]).join(', ') || '–'}</span>}
            </span>
            <button type="button" onClick={() => void copy(u)} aria-label={t.copy(u)} className="shrink-0 border-2 border-border bg-background p-2">{copied === u ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{tab === 'people' ? t.people2 : t.note}</p>
    </div>
  );
}
