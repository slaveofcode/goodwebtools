import { useMemo, useState } from 'react';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { analysePassword, crackSeconds, duration, ATTACKS, COMMON, type Attack, type DurationUnit, type Kind } from '@/tools/dev/password-strength.lib';
import { localizePath, type Lang } from '@/i18n/config';

const TR = {
  en: {
    pw: 'Password to check', show: 'Show', hide: 'Hide', safe: 'Checked on this device only. What you type is never sent, saved or logged.',
    own: 'Words connected to you (optional)', ownHint: 'Name, pet, city, birthday: separate with commas. People who know you try these first.',
    score: ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'], empty: 'Type a password to see how strong it is.', chars: (n: number) => `${n} characters`,
    time: 'Time to crack it (estimate)', timeHint: 'Both ends assume the attacker tries known words and patterns first. The low end adds clever guessing for the rest, the high end every combination of it.',
    attack: { online: 'Guessing on a website that allows 100 tries an hour', slow: 'Stolen database, well protected (10 thousand tries a second)', fast: 'Stolen database, poorly protected (100 billion tries a second)' } as Record<Attack['id'], string>,
    made: 'What an attacker sees', kind: { common: 'very common password', word: 'dictionary word', own: 'about you', repeat: 'repeated', sequence: 'sequence', keyboard: 'keys in a row', year: 'year', date: 'date', random: 'no pattern found' } as Record<Kind, string>,
    how: 'How to make it better',
    tip: {
      common: 'Drop common passwords. Swapping letters for symbols (P@ssw0rd) or adding a capital hardly helps.', word: 'One or two ordinary words are quick to guess. Use four or more unrelated words.', own: 'Leave out names, places and dates connected to you.',
      repeat: 'Repeating a character or a block adds almost nothing.', sequence: 'Avoid runs like abcd or 1234.', keyboard: 'Avoid keys next to each other, like qwerty or asdfgh.', year: 'Years and dates are tried early. Leave them out.', date: 'Years and dates are tried early. Leave them out.',
      long: 'Make it longer: 14 characters or more, or four or more random words.', good: 'Good. Use it for one account only, and turn on two-step login where you can.',
    },
    limits: (n: number) => `This is an estimate. It knows about ${n} common passwords and the usual patterns, not every leak, so a password that was already leaked can look strong here.`, gen: 'Make a random password',
    unit: { instant: () => 'less than a second', second: (n: string) => `${n} sec`, minute: (n: string) => `${n} min`, hour: (n: string) => `${n} hours`, day: (n: string) => `${n} days`, month: (n: string) => `${n} months`, year: (n: string) => `${n} years`, forever: () => 'over a million years' } as Record<DurationUnit, (n: string) => string>,
  },
  id: {
    pw: 'Password yang dicek', show: 'Tampilkan', hide: 'Sembunyikan', safe: 'Hanya dicek di perangkat ini. Yang Anda ketik tidak pernah dikirim, disimpan, atau dicatat.',
    own: 'Kata yang terkait dengan Anda (opsional)', ownHint: 'Nama, hewan peliharaan, kota, tanggal lahir: pisahkan dengan koma. Orang yang mengenal Anda mencoba ini lebih dulu.',
    score: ['Sangat lemah', 'Lemah', 'Cukup', 'Kuat', 'Sangat kuat'], empty: 'Ketik password untuk melihat kekuatannya.', chars: (n: number) => `${n} karakter`,
    time: 'Waktu untuk membobolnya (perkiraan)', timeHint: 'Keduanya menganggap penyerang mencoba kata dan pola yang dikenal lebih dulu. Angka rendah: sisanya ditebak dengan cerdik. Angka tinggi: semua kombinasi sisanya dicoba.',
    attack: { online: 'Menebak di situs yang membatasi 100 percobaan per jam', slow: 'Database bocor, terlindungi baik (10 ribu percobaan per detik)', fast: 'Database bocor, terlindungi buruk (100 miliar percobaan per detik)' } as Record<Attack['id'], string>,
    made: 'Yang dilihat penyerang', kind: { common: 'password sangat umum', word: 'kata kamus', own: 'terkait Anda', repeat: 'berulang', sequence: 'berurutan', keyboard: 'tombol berderet', year: 'tahun', date: 'tanggal', random: 'tidak ada pola' } as Record<Kind, string>,
    how: 'Cara memperkuatnya',
    tip: {
      common: 'Jangan pakai password umum. Mengganti huruf dengan simbol (P@ssw0rd) atau menambah huruf besar hampir tidak membantu.', word: 'Satu atau dua kata biasa cepat ditebak. Pakai empat kata atau lebih yang tidak berhubungan.', own: 'Jangan pakai nama, tempat, dan tanggal yang terkait dengan Anda.',
      repeat: 'Mengulang karakter atau potongan hampir tidak menambah kekuatan.', sequence: 'Hindari urutan seperti abcd atau 1234.', keyboard: 'Hindari tombol yang berderet, seperti qwerty atau asdfgh.', year: 'Tahun dan tanggal dicoba lebih awal. Jangan dipakai.', date: 'Tahun dan tanggal dicoba lebih awal. Jangan dipakai.',
      long: 'Buat lebih panjang: 14 karakter atau lebih, atau empat kata acak atau lebih.', good: 'Bagus. Pakai hanya untuk satu akun, dan aktifkan verifikasi dua langkah jika tersedia.',
    },
    limits: (n: number) => `Ini perkiraan. Tool ini mengenal sekitar ${n} password umum dan pola yang lazim, bukan semua data bocor, jadi password yang sudah pernah bocor bisa tampak kuat di sini.`, gen: 'Buat password acak',
    unit: { instant: () => 'kurang dari sedetik', second: (n: string) => `${n} detik`, minute: (n: string) => `${n} menit`, hour: (n: string) => `${n} jam`, day: (n: string) => `${n} hari`, month: (n: string) => `${n} bulan`, year: (n: string) => `${n} tahun`, forever: () => 'lebih dari sejuta tahun' } as Record<DurationUnit, (n: string) => string>,
  },
};

const COLORS = ['bg-red-500', 'bg-orange-400', 'bg-yellow-300', 'bg-lime-400', 'bg-green-500'];

export default function PasswordStrength({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [own, setOwn] = useState('');
  const r = useMemo(() => analysePassword(pw, { year: new Date().getFullYear(), own: own.split(/[,;\n]+/) }), [pw, own]);

  const time = (seconds: number) => { const d = duration(seconds); return t.unit[d.unit](d.n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US')); };
  const range = (a: Attack) => { const lo = time(crackSeconds(r.low, a)), hi = time(crackSeconds(r.high, a)); return lo === hi ? lo : `${lo} – ${hi}`; };
  const found = [...new Set(r.parts.map(p => p.kind))].filter((k): k is Exclude<Kind, 'random'> => k !== 'random');
  const tips = [...new Set([...found.filter(() => r.score < 4).map(k => t.tip[k]), ...(r.score < 3 ? [t.tip.long] : [t.tip.good])])];
  const h2 = 'text-sm font-black uppercase tracking-wide';

  return (
    <div className="space-y-5">
      <div className="space-y-1 text-sm">
        <label htmlFor="pw-check" className="block font-semibold">{t.pw}</label>
        <div className="flex gap-2">
          <input id="pw-check" type={show ? 'text' : 'password'} value={pw} onChange={e => setPw(e.target.value)} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} data-lpignore="true" data-1p-ignore
            className="w-full min-w-0 border-2 border-border bg-muted p-3 font-mono text-base" />
          <Button variant="secondary" onClick={() => setShow(s => !s)} aria-label={show ? t.hide : t.show}>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
        </div>
        <p className="flex items-start gap-1.5 pt-1 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />{t.safe}</p>
      </div>
      <div className="space-y-1 text-sm">
        <label htmlFor="pw-own" className="block font-semibold">{t.own}</label>
        <input id="pw-own" value={own} onChange={e => setOwn(e.target.value)} autoComplete="off" className="w-full border-2 border-border bg-muted p-2" />
        <p className="text-muted-foreground">{t.ownHint}</p>
      </div>

      {!pw ? <p className="text-sm font-semibold">{t.empty}</p> : (
        <>
          <section className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span data-testid="score" aria-live="polite" className="text-2xl font-black">{t.score[r.score]}</span>
              <span className="text-sm text-muted-foreground">{t.chars(Array.from(pw).length)}</span>
            </div>
            <div aria-hidden="true" className="grid grid-cols-5 gap-1">{COLORS.map((_, i) => <span key={i} className={`h-4 border-2 border-border ${i <= r.score ? COLORS[r.score] : 'bg-muted'}`} />)}</div>
          </section>

          <section className="space-y-2">
            <h2 className={h2}>{t.time}</h2>
            <ul data-testid="times" className="divide-y-2 divide-border border-2 border-border text-sm">
              {ATTACKS.map(a => (
                <li key={a.id} data-attack={a.id} className="flex flex-col gap-x-4 p-3 sm:flex-row sm:justify-between"><span>{t.attack[a.id]}</span><b className="sm:text-right">{range(a)}</b></li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">{t.timeHint}</p>
          </section>

          <section className="space-y-2">
            <h2 className={h2}>{t.made}</h2>
            <ul data-testid="parts" className="flex flex-wrap gap-2 text-sm">
              {r.parts.map((p, i) => (
                <li key={i} data-kind={p.kind} className={`max-w-full border-2 border-border px-2 py-1 ${p.kind === 'random' ? 'bg-muted' : 'bg-yellow-300 text-black'}`}>
                  <b className="block break-all font-mono">{show ? p.token : '•'.repeat(Math.min(24, p.token.length))}</b><span className="text-xs">{t.kind[p.kind]}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className={h2}>{t.how}</h2>
            <ul data-testid="tips" className="list-inside list-disc space-y-1 text-sm">{tips.map(x => <li key={x}>{x}</li>)}</ul>
          </section>
        </>
      )}
      <p className="text-sm text-muted-foreground">{t.limits(COMMON.length)} <a href={localizePath('/tools/password-gen', lang)} className="font-bold text-foreground underline">{t.gen}</a></p>
    </div>
  );
}
