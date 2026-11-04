import Skeleton from '@/common/components/atom/skeleton';
import { CalendarX, RefreshCw, type LucideIcon } from 'lucide-react';
import { PanelSection, PanelTextButton } from '../../../components/ui';
import { bsT } from '../messages';

/** Subtitle placeholder while a row's value is still loading. */
export const SubtitleSkeleton = () => <span className="block h-3 w-24 animate-pulse rounded bg-black/[0.07]" aria-hidden />;

/** Empty / error state: grey circle + one line + optional text action. */
export const StateBox = ({ icon: Icon, message, title, action }: { icon: LucideIcon; message: string; title?: string; action?: { label: string; onClick: () => void } }) => (
  <PanelSection className="flex flex-col items-center gap-2 px-6 py-8 text-center">
    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-[#8a8a8a]" aria-hidden>
      <Icon className="h-6 w-6" strokeWidth={1.8} />
    </span>
    {title ? <p className="text-[15px] font-medium leading-6 text-[#222]">{title}</p> : null}
    <p className="text-[13px] leading-6 text-[#767c86]">{message}</p>
    {action ? <PanelTextButton icon={RefreshCw} onClick={action.onClick}>{action.label}</PanelTextButton> : null}
  </PanelSection>
);

export const EmptyState = ({ title, message }: { title: string; message: string }) => <StateBox icon={CalendarX} title={title} message={message} />;

export const LoadFailed = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <StateBox icon={RefreshCw} message={message} action={{ label: bsT('common', 'retry'), onClick: onRetry }} />
);

/** Skeleton shaped like an accordion header row. */
export const RowsSkeleton = ({ rows = 2, hint }: { rows?: number; hint?: string }) => (
  <>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex min-h-[56px] items-center gap-3 rounded-2xl bg-white px-4 py-3" aria-hidden>
        <Skeleton w="40px" h="40px" rounded="full" />
        <Skeleton w="45%" h="0.875rem" rounded="md" />
      </div>
    ))}
    {hint ? <p className="px-1 pt-1 text-center text-[12.5px] leading-5 text-[#767c86]">{hint}</p> : null}
  </>
);
