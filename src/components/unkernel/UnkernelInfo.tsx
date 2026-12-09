import type { Lang } from '@/i18n/config';
import { FIRST_USE_MB } from '@/services/unkernel/image';
import { COPY, licencesHref, sizeFor } from './copy';
import { useUnkernelSupport } from './useSupport';

interface Props { lang: Lang; toolId: string; needs?: 'serial' | 'usb' }

export function UnkernelInfo({ lang, toolId, needs }: Props) {
  const support = useUnkernelSupport();
  const t = COPY[lang];
  return (
    <div className="space-y-1 border-2 border-border bg-surface p-3 text-sm" data-testid="unkernel-info">
      <p>
        {t.info(sizeFor(FIRST_USE_MB, toolId))}{' '}
        <a href={licencesHref(lang)} className="font-bold underline decoration-2 underline-offset-2" data-testid="unkernel-licences">{t.licences}</a>
      </p>
      {needs && <p className="text-xs opacity-70">{needs === 'serial' ? t.chromiumSerial : t.chromiumUsb}</p>}
      {support && !support.ok && (
        <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
          {t.unsupported(support.reason)} {t.supportedBrowsers}
        </p>
      )}
    </div>
  );
}
