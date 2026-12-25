import { useId, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { RupiahInput } from './RupiahInput';
import { parseRupiah, rupiah } from '@/tools/calculators/money.lib';
import { calcWaris, frac, SINGLE, type HeirKey, type Heirs, type WarisError } from '@/tools/calculators/waris.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: 'Estimate how an estate is divided under Islamic inheritance law (faraid), following the Syafi’i school as used in Indonesia. Enter the estate and who is left behind; every heir’s share is shown as a fraction and in rupiah, with the reason. Runs in your browser.',
    estate: 'Estate (all assets)', funeral: 'Funeral costs', debts: 'Debts', wasiat: 'Bequest (wasiat, optional)',
    wasiatHint: 'A bequest can take at most 1/3 of what is left after funeral costs and debts, and not to an heir.',
    deceased: 'The deceased was', man: 'a man', woman: 'a woman', heirs: 'Heirs left behind',
    groups: { spouse: 'Spouse', children: 'Children & grandchildren (from sons)', parents: 'Parents & grandparents', siblings: 'Brothers & sisters' },
    labels: {
      husband: 'Husband', wives: 'Wives', sons: 'Sons', daughters: 'Daughters', sonsSons: 'Son’s sons', sonsDaughters: 'Son’s daughters',
      father: 'Father', mother: 'Mother', grandfather: 'Paternal grandfather (father’s father)', grandmotherMaternal: 'Maternal grandmother (mother’s mother)',
      grandmotherPaternal: 'Paternal grandmother (father’s mother)', fullBrothers: 'Full brothers', fullSisters: 'Full sisters',
      paternalBrothers: 'Half-brothers (same father)', paternalSisters: 'Half-sisters (same father)', maternalBrothers: 'Half-brothers (same mother)', maternalSisters: 'Half-sisters (same mother)',
    } as Record<HeirKey, string>,
    less: (s: string) => `Fewer ${s}`, more: (s: string) => `More ${s}`,
    net: 'Net estate', wasiatPaid: 'Bequest paid', capped: '(capped at 1/3)', distributable: 'Estate to divide',
    colHeir: 'Heir', colBasis: 'Rule', colShare: 'Share', colAmount: 'Amount', each: 'each',
    blocked: 'Heirs who receive nothing (mahjub)', aul: (a: number, b: number) => `‘Aul: the fixed shares add up to more than the estate, so the base ${a} is raised to ${b} and every share shrinks in proportion.`,
    radd: 'Radd: the fixed shares leave something over and there is no ‘asabah, so the rest goes back to the heirs in proportion to their shares (not to the husband or wife while others inherit).',
    errors: {
      bothSpouses: 'Pick either a husband or wives, not both.', noHeirs: 'Add at least one heir.',
      debtsExceed: 'Funeral costs and debts are larger than the estate, so there is nothing to divide. Debts are paid first, as far as the estate allows.',
    } as Record<WarisError, string>,
    disclaimer: 'This is an estimate for learning. Real cases can involve heirs or rules not covered here (for example ahli waris pengganti in KHI Article 185, wasiat wajibah, or disputed assets). For a binding division, ask a scholar or apply to the Pengadilan Agama (religious court).',
    sources: 'Rules: an-Nisa’ 4:11, 4:12, 4:176; Sahih al-Bukhari 6736; Matn ar-Rahbiyyah (Syafi’i); Kompilasi Hukum Islam Book II.',
  },
  id: {
    intro: 'Perkirakan pembagian harta warisan menurut hukum waris Islam (faraid) mazhab Syafi’i seperti yang dipakai di Indonesia. Masukkan nilai harta dan siapa saja yang ditinggalkan; bagian setiap ahli waris tampil sebagai pecahan dan rupiah, lengkap dengan alasannya. Berjalan di browser Anda.',
    estate: 'Harta peninggalan (seluruhnya)', funeral: 'Biaya pengurusan jenazah', debts: 'Utang', wasiat: 'Wasiat (opsional)',
    wasiatHint: 'Wasiat paling banyak 1/3 dari sisa setelah biaya jenazah dan utang, dan tidak untuk ahli waris.',
    deceased: 'Pewaris adalah', man: 'laki-laki', woman: 'perempuan', heirs: 'Ahli waris yang ditinggalkan',
    groups: { spouse: 'Suami / istri', children: 'Anak & cucu (dari anak laki-laki)', parents: 'Orang tua & kakek-nenek', siblings: 'Saudara' },
    labels: {
      husband: 'Suami', wives: 'Istri', sons: 'Anak laki-laki', daughters: 'Anak perempuan', sonsSons: 'Cucu laki-laki (dari anak laki-laki)', sonsDaughters: 'Cucu perempuan (dari anak laki-laki)',
      father: 'Ayah', mother: 'Ibu', grandfather: 'Kakek (ayah dari ayah)', grandmotherMaternal: 'Nenek (ibu dari ibu)',
      grandmotherPaternal: 'Nenek (ibu dari ayah)', fullBrothers: 'Saudara laki-laki kandung', fullSisters: 'Saudara perempuan kandung',
      paternalBrothers: 'Saudara laki-laki seayah', paternalSisters: 'Saudara perempuan seayah', maternalBrothers: 'Saudara laki-laki seibu', maternalSisters: 'Saudara perempuan seibu',
    } as Record<HeirKey, string>,
    less: (s: string) => `Kurangi ${s}`, more: (s: string) => `Tambah ${s}`,
    net: 'Harta bersih', wasiatPaid: 'Wasiat dibayarkan', capped: '(dibatasi 1/3)', distributable: 'Harta yang dibagi',
    colHeir: 'Ahli waris', colBasis: 'Ketentuan', colShare: 'Bagian', colAmount: 'Jumlah', each: 'per orang',
    blocked: 'Ahli waris yang tidak mendapat bagian (mahjub)', aul: (a: number, b: number) => `‘Aul: jumlah bagian tetap melebihi harta, maka asal masalah ${a} dinaikkan menjadi ${b} dan setiap bagian mengecil secara proporsional.`,
    radd: 'Radd: setelah bagian tetap masih ada sisa dan tidak ada ‘asabah, maka sisa dikembalikan kepada ahli waris sebanding bagiannya (tidak kepada suami/istri selama ada ahli waris lain).',
    errors: {
      bothSpouses: 'Pilih suami atau istri saja, tidak keduanya.', noHeirs: 'Tambahkan minimal satu ahli waris.',
      debtsExceed: 'Biaya jenazah dan utang lebih besar dari harta, jadi tidak ada yang dibagi. Utang dibayar lebih dulu sejauh harta mencukupi.',
    } as Record<WarisError, string>,
    disclaimer: 'Ini perkiraan untuk belajar. Kasus nyata bisa melibatkan ahli waris atau ketentuan yang tidak dicakup di sini (misalnya ahli waris pengganti dalam KHI Pasal 185, wasiat wajibah, atau harta yang disengketakan). Untuk pembagian yang mengikat, tanyakan kepada ulama atau ajukan ke Pengadilan Agama.',
    sources: 'Dasar: an-Nisa’ 4:11, 4:12, 4:176; Shahih al-Bukhari 6736; Matn ar-Rahbiyyah (Syafi’i); Kompilasi Hukum Islam Buku II.',
  },
};

const GROUPS: { key: 'spouse' | 'children' | 'parents' | 'siblings'; heirs: HeirKey[] }[] = [
  { key: 'spouse', heirs: ['husband', 'wives'] },
  { key: 'children', heirs: ['sons', 'daughters', 'sonsSons', 'sonsDaughters'] },
  { key: 'parents', heirs: ['father', 'mother', 'grandfather', 'grandmotherMaternal', 'grandmotherPaternal'] },
  { key: 'siblings', heirs: ['fullBrothers', 'fullSisters', 'paternalBrothers', 'paternalSisters', 'maternalBrothers', 'maternalSisters'] },
];
const EMPTY: Heirs = {
  husband: 0, wives: 0, sons: 0, daughters: 0, father: 0, mother: 0, grandfather: 0, grandmotherMaternal: 0, grandmotherPaternal: 0,
  sonsSons: 0, sonsDaughters: 0, fullBrothers: 0, fullSisters: 0, paternalBrothers: 0, paternalSisters: 0, maternalBrothers: 0, maternalSisters: 0,
};

export default function WarisCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const L = lang === 'id' ? 'id' : 'en';
  const uid = useId();
  const [estate, setEstate] = useState('1.200.000.000');
  const [funeral, setFuneral] = useState('');
  const [debts, setDebts] = useState('');
  const [wasiat, setWasiat] = useState('');
  const [male, setMale] = useState(true);
  const [heirs, setHeirs] = useState<Heirs>({ ...EMPTY, wives: 1, sons: 1, daughters: 1, mother: 1 });

  const setSex = (m: boolean) => { setMale(m); setHeirs(h => ({ ...h, husband: m ? 0 : h.husband, wives: m ? h.wives : 0 })); };
  const set = (k: HeirKey, v: number) => setHeirs(h => ({ ...h, [k]: Math.max(0, Math.min(SINGLE.includes(k) ? 1 : k === 'wives' ? 4 : 20, v)) }));

  const r = useMemo(() => calcWaris({ estate: parseRupiah(estate), funeral: parseRupiah(funeral), debts: parseRupiah(debts), wasiat: parseRupiah(wasiat), heirs }),
    [estate, funeral, debts, wasiat, heirs]);
  const pct = (f: [number, number]) => (frac.num(f) * 100).toLocaleString(L === 'id' ? 'id-ID' : 'en', { maximumFractionDigits: 2 }) + '%';

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <RupiahInput label={t.estate} value={estate} onChange={setEstate} testId="estate" />
        <RupiahInput label={t.funeral} value={funeral} onChange={setFuneral} testId="funeral" />
        <RupiahInput label={t.debts} value={debts} onChange={setDebts} testId="debts" />
        <RupiahInput label={t.wasiat} value={wasiat} onChange={setWasiat} testId="wasiat" hint={t.wasiatHint} />
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-bold">{t.heirs}</h3>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">{t.deceased}</span>
          {[true, false].map(m => (
            <button key={String(m)} onClick={() => setSex(m)} aria-pressed={male === m}
              className={`border-2 px-3 py-1 text-sm font-medium transition-all ${male === m ? 'border-border bg-accent text-accent-foreground shadow-brutal' : 'border-border hover:shadow-brutal'}`}>
              {m ? t.man : t.woman}
            </button>
          ))}
        </div>
        {GROUPS.map(g => (
          <fieldset key={g.key} className="border-2 border-border p-3">
            <legend className="px-1 text-xs font-bold uppercase tracking-wide">{t.groups[g.key]}</legend>
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
              {g.heirs.filter(k => !(k === 'husband' && male) && !(k === 'wives' && !male)).map(k => SINGLE.includes(k) ? (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={heirs[k] > 0} onChange={e => set(k, e.target.checked ? 1 : 0)} className="h-4 w-4 accent-accent" />{t.labels[k]}
                </label>
              ) : (
                <div key={k} className="flex items-center justify-between gap-2 text-sm">
                  <label htmlFor={`${uid}-${k}`} className="min-w-0">{t.labels[k]}</label>
                  <span className="flex shrink-0 items-stretch border-2 border-border">
                    <button type="button" aria-label={t.less(t.labels[k])} onClick={() => set(k, heirs[k] - 1)} className="px-2 hover:bg-muted"><Minus className="h-3.5 w-3.5" /></button>
                    <input id={`${uid}-${k}`} value={heirs[k]} onChange={e => set(k, Number(e.target.value.replace(/\D/g, '')) || 0)} inputMode="numeric"
                      className="w-10 border-x-2 border-border bg-muted p-1 text-center tabular-nums" />
                    <button type="button" aria-label={t.more(t.labels[k])} onClick={() => set(k, heirs[k] + 1)} className="px-2 hover:bg-muted"><Plus className="h-3.5 w-3.5" /></button>
                  </span>
                </div>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      {!r.ok ? <Alert variant="error">{t.errors[r.error]}</Alert> : (
        <div className="space-y-4">
          <div className="divide-y divide-border border-2 border-border text-sm">
            <div className="flex justify-between gap-3 px-3 py-2"><span className="text-muted-foreground">{t.net}</span><span className="tabular-nums">{rupiah(r.net)}</span></div>
            {r.wasiat > 0 && <div className="flex justify-between gap-3 px-3 py-2"><span className="text-muted-foreground">{t.wasiatPaid} {r.wasiatCapped && t.capped}</span><span data-testid="wasiat-paid" className="tabular-nums">− {rupiah(r.wasiat)}</span></div>}
            <div className="flex justify-between gap-3 bg-lime-100 px-3 py-2 font-bold text-black dark:bg-lime-900/40 dark:text-white"><span>{t.distributable}</span><span data-testid="distributable" className="tabular-nums">{rupiah(r.distributable)}</span></div>
          </div>

          {r.aul && <p data-testid="aul" className="border-2 border-border bg-yellow-100 p-3 text-sm text-black">{t.aul(r.aul.from, r.aul.to)}</p>}
          {r.radd && <p data-testid="radd" className="border-2 border-border bg-yellow-100 p-3 text-sm text-black">{t.radd}</p>}
          {r.special && <p data-testid="special" className="border-2 border-border bg-sky-100 p-3 text-sm text-black">{r.special[L]}</p>}

          <ul data-testid="shares" className="space-y-2">
            {r.shares.map(s => (
              <li key={s.heir} data-heir={s.heir} className="border-2 border-border p-3 text-sm shadow-brutal-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-bold">{t.labels[s.heir]}{s.count > 1 ? ` × ${s.count}` : ''}</span>
                  <span className="tabular-nums"><b data-testid="fraction">{frac.str(s.fraction)}</b> · {pct(s.fraction)}</span>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-xs text-muted-foreground">{t.colBasis}: {s.basis}</span>
                  <span className="text-lg font-black tabular-nums" data-testid="amount">{rupiah(s.amount)}</span>
                </div>
                {s.count > 1 && <div className="text-right text-xs tabular-nums">{rupiah(s.perPerson)} {t.each}</div>}
                <p className="mt-1 text-xs">{s.note[L]}</p>
              </li>
            ))}
          </ul>

          {r.blocked.length > 0 && (
            <div className="space-y-1">
              <h3 className="text-sm font-bold">{t.blocked}</h3>
              <ul data-testid="blocked" className="list-disc space-y-0.5 pl-5 text-sm">
                {r.blocked.map(b => <li key={b.heir} data-heir={b.heir}><b>{t.labels[b.heir]}</b>{b.count > 1 ? ` × ${b.count}` : ''}: {b.by[L]}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}

      <p data-testid="disclaimer" className="border-2 border-border bg-orange-100 p-3 text-sm font-medium text-black">{t.disclaimer}</p>
      <p className="text-xs text-muted-foreground">{t.sources}</p>
    </div>
  );
}

