import { SkeletonBubbles } from '../app/components/MessagesSkeleton';
import { useRouter } from 'next/router';
import PillTabs from '../app/components/PillTabs';

/**
 * The messenger's own first frame, shown from the moment /_/chats opens until the real list is
 * on screen — the same header (title + search), chips and 70px rows as the list itself, so the
 * page never jumps between two different skeletons or flashes white.
 */
const TITLE_W = ['w-[58%]', 'w-[48%]', 'w-[72%]', 'w-[58%]', 'w-[44%]', 'w-[62%]', 'w-[50%]', 'w-[66%]'];
const PREVIEW_W = ['w-[82%]', 'w-[65%]', 'w-[82%]', 'w-[55%]', 'w-[74%]', 'w-[60%]', 'w-[80%]', 'w-[58%]'];
const SKEL = 'block animate-pulse bg-slate-200';
const SKELETON_TABS = [
  { id: 'all', label: 'همه' },
  { id: 'unread', label: 'خوانده‌نشده' },
];

export const NativeChatsSkeleton = ({ chatDetail = false }: { chatDetail?: boolean }) =>
  chatDetail ? (
    <div className="absolute inset-0 z-10 flex h-full w-full flex-col bg-[#efeff4]" role="status" aria-label="در حال بارگذاری گفت‌وگو" dir="rtl">
      <div className="flex items-center gap-1.5 px-1.5 pb-1 pt-[calc(5px+env(safe-area-inset-top,0px))]">
        <span className="block size-[46px] shrink-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]" />
        <span className="flex h-[46px] flex-1 items-center gap-2 rounded-full bg-white ps-0.5 shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
          <span className={`${SKEL} size-[42px] rounded-full`} />
          <span className={`${SKEL} h-3 w-1/3 rounded-md`} />
        </span>
        <span className="block h-[46px] w-[88px] shrink-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-end gap-2 overflow-hidden px-2.5 pb-4">
        <SkeletonBubbles />
      </div>
      {/* the composer's own box: white 50px pill with the blue mic at its end */}
      <div className="px-2 pb-[max(0.875rem,calc(env(safe-area-inset-bottom)+0.375rem))] pt-1">
        <span className="flex h-[50px] items-center justify-end rounded-[25px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.12)]">
          <span className="m-[3px] block size-11 rounded-full bg-primary" />
        </span>
      </div>
    </div>
  ) : (
    <div className="absolute inset-0 z-10 flex h-full w-full flex-col overflow-hidden bg-white" role="status" aria-label="در حال بارگذاری گفت‌وگوها" dir="rtl">
      <div className="px-3 pt-[env(safe-area-inset-top,0px)]">
        <div className="flex h-14 items-center justify-between gap-2">
          <span className="text-[20px] font-semibold text-slate-900">گفت‌وگوها</span>
          <span className={`${SKEL} -me-1.5 size-10 rounded-full !bg-slate-100`} />
        </div>
          <PillTabs className="mb-2 mt-0.5" label="فیلتر گفتگوها" value="all" onChange={undefined} items={SKELETON_TABS} />
      </div>
      {TITLE_W.map((w, i) => (
        <div
          key={i}
          className="relative flex min-h-[70px] items-center gap-3 px-3 py-[9px] after:absolute after:bottom-0 after:end-0 after:start-[76px] after:h-px after:bg-black/[0.06]"
        >
          <span className={`${SKEL} size-[52px] shrink-0 rounded-full`} />
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className={`${SKEL} h-3 rounded-md ${w}`} />
              <span className={`${SKEL} h-2.5 w-9 rounded-md`} />
            </div>
            <span className={`${SKEL} h-2.5 rounded-md ${PREVIEW_W[i]}`} />
          </div>
        </div>
      ))}
    </div>
  );

/**
 * First frame of the other messenger screens (profile, settings, stories, health record): their own
 * #efeff4 page, empty — never the chat list's rows, which used to flash before e.g. the profile.
 */
export const NativeScreenSkeleton = () => (
  <div className="absolute inset-0 z-10 h-full w-full bg-[#efeff4]" role="status" aria-label="در حال بارگذاری" dir="rtl" />
);

/** Which first frame a messenger URL gets. */
export const skeletonKindOfAsPath = (asPath: string): 'list' | 'chat' | 'screen' => {
  const path = asPath.split(/[?#]/)[0];
  if (/^\/_\/chats\/?$/.test(path)) return 'list';
  if (isChatDetailAsPath(path)) return 'chat';
  return 'screen';
};

/** The skeleton for the current URL — from the router, so the server and the first client render agree. */
export const RouteChatsSkeleton = () => {
  const { asPath } = useRouter();
  const kind = skeletonKindOfAsPath(asPath);
  if (kind === 'screen') return <NativeScreenSkeleton />;
  return <NativeChatsSkeleton chatDetail={kind === 'chat'} />;
};

/** «/_/chats/12/» is a chat; the list and «/_/chats/settings/…» are not. */
export const isChatDetailAsPath = (asPath: string) => /^\/_\/chats\/(?!settings(\/|$))[^/?#]+/.test(asPath);
