import { useId } from 'react';
import type { Lang } from '@/i18n/config';
import { useUnkernelEnabled } from '@/stores/unkernel.store';
import { COPY, licencesHref } from './copy';
import { useUnkernelSupport } from './useSupport';

interface Props { lang: Lang; toolId: string }

export function UnkernelToggle({ lang }: Props) {
  const support = useUnkernelSupport();
  const [on, setOn] = useUnkernelEnabled();
  const helpId = useId();
  if (!support?.ok) return null;
  const t = COPY[lang];
  return (
    <div className="flex items-start gap-3 border-2 border-border bg-surface p-3 text-sm" data-testid="unkernel-toggle">
      <input
        type="checkbox"
        role="switch"
        id={`${helpId}-sw`}
        checked={on}
        onChange={e => setOn(e.target.checked)}
        aria-describedby={helpId}
        className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
      />
      <div>
        <label htmlFor={`${helpId}-sw`} className="font-bold">{t.label}</label>
        <p id={helpId} className="text-xs opacity-70">{t.help}</p>
        <a href={licencesHref(lang)} className="text-xs font-bold underline decoration-2 underline-offset-2" data-testid="unkernel-licences">{t.licences}</a>
      </div>
    </div>
  );
}
