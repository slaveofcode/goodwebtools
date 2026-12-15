import { useMemo, useState } from 'react';
import { TextArea } from '@/components/ui/TextArea';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { Alert } from '@/components/ui/Alert';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { decodeJwt } from '@/tools/dev/jwt.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  jwt: string;
  clear: string;
  errInvalid: string;
  errDecode: string;
  notePre: string;
  noteNot: string;
  notePost: string;
  header: string;
  payload: string;
}> = {
  en: {
    jwt: 'JWT',
    clear: 'Clear',
    errInvalid: 'Not a valid JWT — expected at least two dot-separated segments.',
    errDecode: 'Failed to decode token segments.',
    notePre: 'Decoding only — the signature is ',
    noteNot: 'not',
    notePost: ' verified. Nothing leaves your browser.',
    header: 'Header',
    payload: 'Payload',
  },
  id: {
    jwt: 'JWT',
    clear: 'Bersihkan',
    errInvalid: 'Bukan JWT yang valid — diharapkan setidaknya dua segmen yang dipisahkan titik.',
    errDecode: 'Gagal mendekode segmen token.',
    notePre: 'Hanya mendekode — tanda tangan ',
    noteNot: 'tidak',
    notePost: ' diverifikasi. Tidak ada data yang meninggalkan browser Anda.',
    header: 'Header',
    payload: 'Payload',
  },
};

export default function JwtDecode({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [input, setInput] = useState('');

  const { header, payload, error } = useMemo(() => {
    const empty = { header: '', payload: '', error: '' };
    const token = input.trim();
    if (!token) return empty;
    if (token.split('.').length < 2) return { ...empty, error: t.errInvalid };
    try {
      return { ...decodeJwt(token), error: '' };
    } catch {
      return { ...empty, error: t.errDecode };
    }
  }, [input, t]);

  return (
    <div className="space-y-4">
      <TextArea
        label={t.jwt}
        value={input}
        onChange={e => setInput(e.target.value)}
        placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0In0.signature"
        rows={4}
      />

      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" onClick={() => setInput('')} disabled={!input}>
          {t.clear}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        {t.notePre}<strong>{t.noteNot}</strong>{t.notePost}
      </p>

      {error && <Alert variant="error">{error}</Alert>}

      {header && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">{t.header}</span>
            <CopyButton value={header} />
          </div>
          <CodeBlock code={header} language="json" />
        </div>
      )}

      {payload && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">{t.payload}</span>
            <CopyButton value={payload} />
          </div>
          <CodeBlock code={payload} language="json" />
        </div>
      )}
    </div>
  );
}
