import { useMemo, useState } from 'react';
import { ArrowDownUp } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { TextArea } from '@/components/ui/TextArea';
import { CopyButton } from '@/components/ui/CopyButton';
import { Segmented } from '@/components/ui/Segmented';
import { textToBytes, bytesToText, caesar, caesarAll, vigenere, atbash, type Radix } from '@/tools/dev/text-binary.lib';
import { localizePath, type Lang } from '@/i18n/config';

type Mode = 'encode' | 'decode' | 'cipher';
type Cipher = 'caesar' | 'rot13' | 'vigenere' | 'atbash';

const TR = {
  en: {
    mode: 'What to do', encode: 'Text → Binary / Hex', decode: 'Binary / Hex → Text', cipher: 'Ciphers',
    text: 'Text', code: 'Code', result: 'Result', from: 'Written in', sep: 'Between bytes', space: 'Space', none: 'Nothing', comma: 'Comma',
    base: { 2: 'Binary', 16: 'Hexadecimal', 8: 'Octal', 10: 'Decimal' }, bytes: (n: number) => `${n} bytes (UTF-8)`, swap: 'Swap',
    err: {
      digit: (at: string, b: string) => `“${at}” is not ${b.toLowerCase()}. Check the digits or pick another base.`,
      length: (at: string, b: string) => `“${at}” does not split into whole bytes in ${b.toLowerCase()}. A digit may be missing.`,
      range: (at: string) => `“${at}” is more than one byte can hold (255).`,
      utf8: 'These bytes are not valid UTF-8 text. They may be another kind of file, or a byte is missing.',
    },
    which: 'Cipher', names: { caesar: 'Caesar', rot13: 'ROT13', vigenere: 'Vigenère', atbash: 'Atbash' },
    dir: 'Direction', enc: 'Encrypt', dec: 'Decrypt', shift: 'Shift', key: 'Key word', needKey: 'Type a key word with at least one letter.',
    all: 'Do not know the shift? All 25 possibilities', same: 'Doing it twice gives the original text back, so there is no separate decrypt.',
    note: 'These ciphers are for puzzles and learning. They are easy to break, so do not use them for secrets.', safe: 'Encrypt text for real (AES)',
  },
  id: {
    mode: 'Yang dilakukan', encode: 'Teks → Biner / Hex', decode: 'Biner / Hex → Teks', cipher: 'Sandi',
    text: 'Teks', code: 'Kode', result: 'Hasil', from: 'Ditulis dalam', sep: 'Di antara byte', space: 'Spasi', none: 'Tanpa pemisah', comma: 'Koma',
    base: { 2: 'Biner', 16: 'Heksadesimal', 8: 'Oktal', 10: 'Desimal' }, bytes: (n: number) => `${n} byte (UTF-8)`, swap: 'Tukar',
    err: {
      digit: (at: string, b: string) => `“${at}” bukan ${b.toLowerCase()}. Periksa angkanya atau pilih basis lain.`,
      length: (at: string, b: string) => `“${at}” tidak bisa dibagi menjadi byte utuh dalam ${b.toLowerCase()}. Mungkin ada digit yang kurang.`,
      range: (at: string) => `“${at}” melebihi isi satu byte (255).`,
      utf8: 'Byte ini bukan teks UTF-8 yang valid. Mungkin ini jenis berkas lain, atau ada byte yang hilang.',
    },
    which: 'Sandi', names: { caesar: 'Caesar', rot13: 'ROT13', vigenere: 'Vigenère', atbash: 'Atbash' },
    dir: 'Arah', enc: 'Enkripsi', dec: 'Dekripsi', shift: 'Geseran', key: 'Kata kunci', needKey: 'Ketik kata kunci dengan minimal satu huruf.',
    all: 'Tidak tahu geserannya? Semua 25 kemungkinan', same: 'Jika dilakukan dua kali, teks asli kembali, jadi tidak ada mode dekripsi terpisah.',
    note: 'Sandi ini untuk teka-teki dan belajar. Semuanya mudah dipecahkan, jadi jangan dipakai untuk rahasia.', safe: 'Enkripsi teks sungguhan (AES)',
  },
};

const BASES: Radix[] = [2, 16, 8, 10];

export default function TextToBinary({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [mode, setMode] = useState<Mode>('encode');
  const [text, setText] = useState('Halo');
  const [code, setCode] = useState('01001000 01100001 01101100 01101111');
  const [radix, setRadix] = useState<Radix>(2);
  const [sep, setSep] = useState(' ');
  const [cipher, setCipher] = useState<Cipher>('caesar');
  const [decrypt, setDecrypt] = useState(false);
  const [shift, setShift] = useState(3);
  const [key, setKey] = useState('');

  const decoded = useMemo(() => bytesToText(code, radix), [code, radix]);
  const secret = cipher === 'caesar' ? caesar(text, decrypt ? -shift : shift) : cipher === 'rot13' ? caesar(text, 13) : cipher === 'atbash' ? atbash(text) : vigenere(text, key, decrypt);
  const oneWay = cipher === 'rot13' || cipher === 'atbash';

  const select = 'w-full border-2 border-border bg-background px-2 py-2 text-sm';
  const output = (value: string, testId: string) => (
    <div className="space-y-2">
      <div data-testid={testId} className="max-h-72 min-h-[3rem] overflow-auto whitespace-pre-wrap break-all border-2 border-border bg-muted p-3 font-mono text-sm">{value}</div>
      <CopyButton value={value} />
    </div>
  );

  return (
    <div className="space-y-5">
      <Segmented label={t.mode} value={mode} onChange={setMode} options={(['encode', 'decode', 'cipher'] as Mode[]).map(v => ({ value: v, label: t[v] as string }))} />

      {mode === 'decode'
        ? <TextArea label={t.code} aria-label={t.code} value={code} onChange={e => setCode(e.target.value)} />
        : <TextArea label={t.text} aria-label={t.text} value={text} onChange={e => setText(e.target.value)} monospace={false} />}

      {mode === 'encode' && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3 text-sm">
            <label className="space-y-1"><span className="block font-semibold">{t.sep}</span>
              <select value={sep} onChange={e => setSep(e.target.value)} className={select}>
                <option value=" ">{t.space}</option><option value=",">{t.comma}</option><option value="">{t.none}</option>
              </select>
            </label>
            <span className="text-muted-foreground">{t.bytes(new TextEncoder().encode(text).length)}</span>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {BASES.map(b => (
              <section key={b} className="space-y-1">
                <h2 className="text-sm font-black uppercase tracking-wide">{t.base[b]}</h2>
                {output(textToBytes(text, b, sep), `out-${b}`)}
              </section>
            ))}
          </div>
        </>
      )}

      {mode === 'decode' && (
        <>
          <Segmented label={t.from} value={radix} onChange={setRadix} options={BASES.map(b => ({ value: b, label: t.base[b] }))} />
          {'error' in decoded
            ? <Alert variant="error">{decoded.error === 'utf8' ? t.err.utf8 : t.err[decoded.error](decoded.at.slice(0, 40), t.base[radix])}</Alert>
            : (
              <section className="space-y-1">
                <h2 className="text-sm font-black uppercase tracking-wide">{t.result}</h2>
                {output(decoded.text, 'decoded')}
              </section>
            )}
        </>
      )}

      {mode === 'cipher' && (
        <>
          <Segmented label={t.which} value={cipher} onChange={setCipher} options={(['caesar', 'rot13', 'vigenere', 'atbash'] as Cipher[]).map(v => ({ value: v, label: t.names[v] }))} />
          <div className="flex flex-wrap items-end gap-4 text-sm">
            {!oneWay && <Segmented label={t.dir} value={decrypt ? 'dec' : 'enc'} onChange={v => setDecrypt(v === 'dec')} options={[{ value: 'enc', label: t.enc }, { value: 'dec', label: t.dec }]} />}
            {cipher === 'caesar' && (
              <label className="w-24 space-y-1"><span className="block font-semibold">{t.shift}</span>
                <select value={shift} onChange={e => setShift(+e.target.value)} className={select}>{Array.from({ length: 25 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
              </label>
            )}
            {cipher === 'vigenere' && (
              <label className="w-full max-w-xs space-y-1"><span className="block font-semibold">{t.key}</span>
                <input value={key} onChange={e => setKey(e.target.value)} autoComplete="off" className="w-full border-2 border-border bg-muted p-2" />
              </label>
            )}
          </div>
          {oneWay && <p className="text-sm text-muted-foreground">{t.same}</p>}
          {secret === null ? <p className="text-sm font-semibold">{t.needKey}</p> : (
            <section className="space-y-2">
              <h2 className="text-sm font-black uppercase tracking-wide">{t.result}</h2>
              {output(secret, 'cipher')}
              <Button variant="secondary" onClick={() => { setText(secret); setDecrypt(d => !d); }} disabled={!secret}><ArrowDownUp className="h-4 w-4" />{t.swap}</Button>
            </section>
          )}
          {cipher === 'caesar' && decrypt && text.trim() && (
            <details className="border-2 border-border p-3 text-sm">
              <summary className="cursor-pointer font-bold">{t.all}</summary>
              <ul data-testid="all-shifts" className="mt-2 space-y-1">
                {caesarAll(text.slice(0, 120)).map(r => <li key={r.shift} className="flex gap-3"><b className="w-6 shrink-0 tabular-nums">{r.shift}</b><span className="break-all">{r.text}</span></li>)}
              </ul>
            </details>
          )}
          <p className="text-sm">{t.note} <a href={localizePath('/tools/text-encrypt', lang)} className="font-bold underline">{t.safe}</a></p>
        </>
      )}
    </div>
  );
}
