import { useEffect, useState } from 'react';
import { quickSupport, type SupportResult } from '@/services/unkernel/engine.lib';

export type Support = SupportResult | null;

/**
 * null until known (the first client render; the server cannot tell). Uses the cheap
 * local probe, so rendering a page never downloads the Linux SDK; the SDK's own
 * checkSupport() runs before a real boot (engine.ts).
 */
export function useUnkernelSupport(): Support {
  const [s, setS] = useState<Support>(null);
  useEffect(() => { setS(quickSupport()); }, []);
  return s;
}
