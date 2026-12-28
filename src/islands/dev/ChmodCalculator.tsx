import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { Segmented } from '@/components/ui/Segmented';
import { parseMode, risks, toClauses, toOctal, toSymbolic, umaskResult, type Risk } from '@/tools/dev/chmod.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    type: 'Type a mode', typeHint: '755, rwxr-xr-x, u=rwx,go=rx or a change such as g+w', bad: 'This is not a file mode. Examples: 644, -rw-r--r--, u+x.', kind: 'For', file: 'File', dir: 'Folder',
    who: ['Owner (u)', 'Group (g)', 'Others (o)'], rights: ['Read (r)', 'Write (w)', 'Execute (x)'], value: 'Digit', special: 'Special bits', setuid: 'setuid (4000)', setgid: 'setgid (2000)', sticky: 'sticky (1000)',
    presets: 'Common modes', octal: 'Octal', symbolic: 'ls -l', clauses: 'Symbolic', command: 'Commands', path: 'File or folder name', means: 'What it means',
    whoText: ['The owner', 'The group', 'Everyone else'], canDo: 'can', nothing: 'has no access',
    can: { file: { r: 'read', w: 'change', x: 'run it' }, dir: { r: 'list the files', w: 'add, rename and delete files', x: 'enter it and open files in it' } },
    wOnly: ' (has no effect without x)', and: 'and',
    presetText: { 644: 'normal files, web pages', 755: 'folders, programs, scripts', 600: 'private keys, passwords', 700: 'private folders, ~/.ssh', 664: 'files shared in a group', 775: 'folders shared in a group', 640: 'config with secrets', 400: 'read-only key files', 1777: 'shared temp folder, /tmp', 777: 'everything for everyone, avoid' } as Record<string, string>,
    risk: { 'world-write': 'Every user and every program on this computer can change this. Web servers do not need it: give the folder to the right owner or group instead.', setuid: 'A program with this bit runs with the rights of its owner or group. Use it only for programs made for it.', 'dir-no-x': 'A folder that can be read but not entered (r without x) shows names only. Folders usually need x wherever they have r.', 'owner-less': 'The owner has fewer rights than others. Linux checks the owner first, so the owner stays locked out.' } as Record<Risk, string>,
    recursive: 'For everything in a folder: folders need x, normal files do not, so set them apart.', umask: 'umask', umaskHint: (f: string, d: string) => `New files get ${f} and new folders ${d}.`, umaskBad: 'A umask has three octal digits, such as 022.',
  },
  id: {
    type: 'Ketik mode', typeHint: '755, rwxr-xr-x, u=rwx,go=rx, atau perubahan seperti g+w', bad: 'Ini bukan mode berkas. Contoh: 644, -rw-r--r--, u+x.', kind: 'Untuk', file: 'Berkas', dir: 'Folder',
    who: ['Pemilik (u)', 'Grup (g)', 'Lainnya (o)'], rights: ['Baca (r)', 'Tulis (w)', 'Jalankan (x)'], value: 'Angka', special: 'Bit khusus', setuid: 'setuid (4000)', setgid: 'setgid (2000)', sticky: 'sticky (1000)',
    presets: 'Mode umum', octal: 'Oktal', symbolic: 'ls -l', clauses: 'Simbolik', command: 'Perintah', path: 'Nama berkas atau folder', means: 'Artinya',
    whoText: ['Pemilik', 'Grup', 'Pengguna lain'], canDo: 'bisa', nothing: 'tidak punya akses',
    can: { file: { r: 'membaca', w: 'mengubah', x: 'menjalankannya' }, dir: { r: 'melihat daftar berkas', w: 'menambah, mengganti nama, dan menghapus berkas', x: 'masuk dan membuka berkas di dalamnya' } },
    wOnly: ' (tidak berpengaruh tanpa x)', and: 'dan',
    presetText: { 644: 'berkas biasa, halaman web', 755: 'folder, program, skrip', 600: 'kunci privat, kata sandi', 700: 'folder pribadi, ~/.ssh', 664: 'berkas bersama dalam grup', 775: 'folder bersama dalam grup', 640: 'konfigurasi berisi rahasia', 400: 'berkas kunci hanya-baca', 1777: 'folder sementara bersama, /tmp', 777: 'semua akses untuk semua orang, hindari' } as Record<string, string>,
    risk: { 'world-write': 'Setiap pengguna dan program di komputer ini bisa mengubahnya. Server web tidak memerlukannya: berikan folder ke pemilik atau grup yang tepat.', setuid: 'Program dengan bit ini berjalan dengan hak pemilik atau grupnya. Pakai hanya untuk program yang memang dirancang untuk itu.', 'dir-no-x': 'Folder yang bisa dibaca tetapi tidak bisa dimasuki (r tanpa x) hanya menampilkan nama. Folder biasanya perlu x di setiap tempat yang punya r.', 'owner-less': 'Hak pemilik lebih sedikit daripada yang lain. Linux memeriksa pemilik lebih dulu, jadi pemilik tetap tidak bisa mengaksesnya.' } as Record<Risk, string>,
    recursive: 'Untuk seluruh isi folder: folder perlu x sedangkan berkas biasa tidak, jadi atur secara terpisah.', umask: 'umask', umaskHint: (f: string, d: string) => `Berkas baru mendapat ${f} dan folder baru ${d}.`, umaskBad: 'umask terdiri dari tiga digit oktal, misalnya 022.',
  },
};

const PRESETS = ['644', '755', '600', '700', '664', '775', '640', '400', '1777', '777'];
const LETTERS = ['r', 'w', 'x'] as const;
/** Quote a path for the shell when it needs it. */
const quote = (s: string) => (/^[\w./~@%+:-]+$/.test(s) && !s.startsWith('-') ? s : `'${(s.startsWith('-') ? `./${s}` : s).replace(/'/g, `'\\''`)}'`);

export default function ChmodCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [mode, setMode] = useState(0o644);
  const [text, setText] = useState('644');
  const [bad, setBad] = useState(false);
  const [kind, setKind] = useState<'file' | 'dir'>('file');
  const [path, setPath] = useState('');
  const [umask, setUmask] = useState('022');

  const set = (m: number) => { setMode(m); setText(toOctal(m)); setBad(false); };
  const type = (s: string) => {
    setText(s);
    // A change such as g+w counts from the mode shown before the typing started.
    const m = parseMode(s, mode);
    setBad(m === null && s.trim() !== '');
    if (m !== null && !/[-+]/.test(s.replace(/^[-dlbcps]?[-rwxsStT]{9}/, ''))) setMode(m);
  };
  /** Changes such as g+w are applied once, when the typing is done. */
  const commit = () => { const m = parseMode(text, mode); if (m !== null) set(m); };

  const target = quote(path.trim() || (kind === 'file' ? 'file.txt' : 'folder'));
  const files = toOctal((mode & 0o666) | (kind === 'file' ? mode & 0o111 : 0)), dirs = toOctal(mode | (mode & 0o444) >> 2);
  const commands = [`chmod ${toOctal(mode)} ${target}`, `chmod ${toClauses(mode)} ${target}`, ...(kind === 'dir' ? [`find ${target} -type d -exec chmod ${dirs} {} +`, `find ${target} -type f -exec chmod ${files} {} +`] : [])];
  const u = /^0?[0-7]{3}$/.test(umask.trim()) ? umaskResult(parseInt(umask, 8)) : null;
  const say = (who: number) => {
    const digit = (mode >> (6 - who * 3)) & 7;
    const parts = LETTERS.filter((_, i) => digit & (4 >> i)).map(l => t.can[kind][l] + (kind === 'dir' && l === 'w' && !(digit & 1) ? t.wOnly : ''));
    return `${t.whoText[who]} ${parts.length ? `${t.canDo} ` : ''}${parts.length ? parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} ${t.and} ${parts[parts.length - 1]}` : t.nothing}.`;
  };
  const h2 = 'text-sm font-black uppercase tracking-wide';
  const field = 'w-full border-2 border-border bg-background p-2 font-mono text-sm';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <label className="w-full space-y-1 text-sm sm:w-80"><span className="block font-semibold">{t.type}</span>
          <input value={text} onChange={e => type(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') commit(); }} spellCheck={false} autoCapitalize="off" className={`${field} !p-3 !text-xl font-bold`} />
          <span className="block text-xs text-muted-foreground">{t.typeHint}</span></label>
        <div className="space-y-1 text-sm"><p className="font-semibold">{t.kind}</p><Segmented label={t.kind} value={kind} onChange={setKind} options={[{ value: 'file', label: t.file }, { value: 'dir', label: t.dir }]} /></div>
      </div>
      {bad && <Alert variant="error">{t.bad}</Alert>}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="min-w-0 space-y-3">
          <table className="w-full table-fixed border-2 border-border text-sm">
            <thead className="bg-muted"><tr><th className="w-[30%]" />{t.rights.map(r => <th key={r} className="px-0.5 py-2 text-center text-xs sm:text-sm">{r}</th>)}<th className="w-12 px-0.5 py-2 text-xs sm:text-sm">{t.value}</th></tr></thead>
            <tbody>
              {t.who.map((w, i) => (
                <tr key={w} className="border-t-2 border-border">
                  <th className="p-2 text-left">{w}</th>
                  {t.rights.map((r, j) => { const bit = 1 << (8 - i * 3 - j); return <td key={r} className="text-center"><label className="flex justify-center p-3"><input type="checkbox" aria-label={`${w}: ${r}`} checked={!!(mode & bit)} onChange={() => set(mode ^ bit)} className="h-5 w-5 accent-accent" /></label></td>; })}
                  <td className="text-center font-mono text-xl font-bold">{(mode >> (6 - i * 3)) & 7}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm"><legend className="mb-1 font-semibold">{t.special}</legend>
            {([[0o4000, t.setuid], [0o2000, t.setgid], [0o1000, t.sticky]] as const).map(([bit, label]) => <label key={bit} className="flex items-center gap-2"><input type="checkbox" checked={!!(mode & bit)} onChange={() => set(mode ^ bit)} className="h-4 w-4 accent-accent" />{label}</label>)}
          </fieldset>
        </section>

        <section className="min-w-0 space-y-3">
          <dl data-testid="result" className="border-2 border-border bg-muted text-sm">
            {([[t.octal, toOctal(mode)], [t.symbolic, `${kind === 'dir' ? 'd' : '-'}${toSymbolic(mode)}`], [t.clauses, toClauses(mode)]] as const).map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-3 border-b border-border/30 px-3 py-2 last:border-0"><dt>{k}</dt><dd className="break-all text-right font-mono text-base font-bold">{v}</dd></div>)}
          </dl>
          <h2 className={h2}>{t.means}</h2>
          <ul data-testid="means" className="list-inside list-disc text-sm">{[0, 1, 2].map(w => <li key={w}>{say(w)}</li>)}</ul>
          {risks(mode, kind).map(r => <p key={r} data-testid="risk" className="flex gap-2 border-2 border-border bg-amber-300 p-3 text-sm font-medium text-black"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{t.risk[r]}</p>)}
        </section>
      </div>

      <section className="space-y-2">
        <h2 className={h2}>{t.command}</h2>
        <label className="block max-w-sm space-y-1 text-sm"><span className="font-semibold">{t.path}</span><input value={path} onChange={e => setPath(e.target.value)} placeholder={kind === 'file' ? 'file.txt' : 'folder'} spellCheck={false} autoCapitalize="off" className={field} /></label>
        <ul data-testid="commands" className="space-y-2">
          {commands.map((c, i) => <li key={i}>{i === 2 && <p className="mb-1 text-sm">{t.recursive}</p>}<div className="flex items-center justify-between gap-2 border-2 border-border p-2"><code className="min-w-0 break-all text-sm">{c}</code><CopyButton value={c} /></div></li>)}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className={h2}>{t.presets}</h2>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PRESETS.map(p => <li key={p}><button type="button" onClick={() => set(parseInt(p, 8))} aria-pressed={toOctal(mode) === p} className={`flex w-full items-baseline gap-3 border-2 border-border p-2 text-left text-sm ${toOctal(mode) === p ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}><b className="w-12 shrink-0 font-mono text-base">{p}</b>{t.presetText[p]}</button></li>)}
        </ul>
      </section>

      <div className="space-y-1 text-sm">
        <label className="flex items-center gap-2 font-semibold">{t.umask}<input value={umask} onChange={e => setUmask(e.target.value)} inputMode="numeric" className={`${field} !w-24`} /></label>
        <p data-testid="umask">{u ? t.umaskHint(`${toOctal(u.file)} (${toSymbolic(u.file)})`, `${toOctal(u.dir)} (${toSymbolic(u.dir)})`) : t.umaskBad}</p>
      </div>
    </div>
  );
}
