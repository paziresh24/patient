import { WifiOff } from 'lucide-react';
import classNames from '@/common/utils/classNames';

export const OFFLINE_TITLE = 'بدون اینترنت';
export const OFFLINE_HINT = 'با وصل شدن اینترنت، این بخش خودکار به‌روز می‌شود.';

/**
 * One look for every part of the app that cannot open without internet (instead of an endless skeleton or a red
 * error). `compact` fits inside a home card; the default fills a page section. It never asks for a retry: the data
 * reloads by itself when the connection is back.
 */
export const OfflineState = ({ compact = false, title = OFFLINE_TITLE, hint = OFFLINE_HINT, className }: { compact?: boolean; title?: string; hint?: string; className?: string }) =>
  compact ? (
    <div role="status" data-testid="offline-state" className={classNames('flex items-center justify-center gap-2 px-4 py-5 text-center', className)}>
      <WifiOff size={18} strokeWidth={1.8} className="shrink-0 text-[#8a8a8a]" aria-hidden />
      <p className="text-[13px] leading-6 text-[#767c86]">
        <span className="font-medium text-[#222]">{title}</span>
        {' · '}
        {hint}
      </p>
    </div>
  ) : (
    <div role="status" data-testid="offline-state" className={classNames('flex flex-col items-center gap-2 rounded-2xl bg-white px-4 py-10 text-center', className)}>
      <span className="mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100 text-[#8a8a8a]">
        <WifiOff size={30} strokeWidth={1.8} aria-hidden />
      </span>
      <p className="text-[15px] font-medium leading-7 text-[#222]">{title}</p>
      <p className="max-w-xs text-[12.5px] leading-6 text-[#767c86]">{hint}</p>
    </div>
  );

export default OfflineState;
