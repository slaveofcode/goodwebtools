import { useEffect, useState } from 'react';
import { unkernelSupport } from '@/services/unkernel/engine';

export type Support = { ok: true } | { ok: false; reason: string } | null;

/** null until known. engine.ts only imports the SDK lazily, so this stays light. */
export function useUnkernelSupport(): Support {
  const [s, setS] = useState<Support>(null);
  useEffect(() => {
    let live = true;
    unkernelSupport().then(r => { if (live) setS(r); }, () => { if (live) setS({ ok: false, reason: 'Unsupported browser' }); });
    return () => { live = false; };
  }, []);
  return s;
}
