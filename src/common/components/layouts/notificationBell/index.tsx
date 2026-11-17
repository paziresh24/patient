import { Bell } from 'lucide-react';
import {
  getInbox,
  inboxQueryKey,
  markAllInboxRead,
  markInboxRead,
  recordInboxClick,
  type InboxItem,
} from '@/common/apis/services/notifications/inbox';
import {
  getSupportInbox,
  markSupportInboxRead,
  supportInboxQueryKey,
  type BellItem,
} from '@/common/apis/services/notifications/supportInbox';
import Modal from '@/common/components/atom/modal';
import Skeleton from '@/common/components/atom/skeleton';
import BellIcon from '@/common/components/icons/bell';
import BellCheckIcon from '@/common/components/icons/bellCheck';
import ChevronIcon from '@/common/components/icons/chevron';
import CloseIcon from '@/common/components/icons/close';
import useCustomize from '@/common/hooks/useCustomize';
import { splunkInstance } from '@/common/services/splunk';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import classNames from '@/common/utils/classNames';
import { openNotificationUrl } from '@/common/utils/openNotificationUrl';
import moment from 'jalali-moment';
import { useRouter } from 'next/router';
import { useCallback, useRef, useState, ReactNode } from 'react';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function formatFullDate(value: string): string {
  const parsed = moment(value);
  if (!parsed.isValid()) return '';
  return parsed.locale('fa').format('jD jMMMM jYYYY · HH:mm');
}

/** «همین حالا» / «۵ دقیقه پیش» within a week, the Jalali date after that. */
function formatRelative(value: string): string {
  const parsed = moment(value);
  if (!parsed.isValid()) return '';
  const age = Date.now() - parsed.valueOf();
  if (age < 60_000) return 'همین حالا';
  if (age < WEEK_MS) return parsed.locale('fa').fromNow();
  return parsed.locale('fa').format('jD jMMMM jYYYY');
}

function badgeLabel(count: number): string {
  if (count > 99) return '+۹۹';
  return String(count);
}

function SectionLabel({ children }: { children: string }) {
  return <h3 className="bg-slate-50 px-5 py-2 text-xs font-semibold text-slate-500">{children}</h3>;
}

function NotificationRow({ item, onSelect }: { item: BellItem; onSelect: (item: BellItem, truncated: boolean) => void }) {
  const bodyRef = useRef<HTMLSpanElement>(null);
  return (
    <li>
      <button
        type="button"
        className={classNames(
          'group flex w-full items-start gap-3 px-5 py-4 text-right transition-colors hover:bg-slate-50',
          !item.read && 'bg-primary/[0.03]',
        )}
        onClick={() => {
          const body = bodyRef.current;
          onSelect(item, !!body && body.scrollHeight > body.clientHeight + 1);
        }}
      >
        <span
          className={classNames(
            'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
            item.read ? 'bg-slate-100 text-slate-400' : 'bg-primary/10 text-primary',
          )}
        >
          <BellIcon className="h-5 w-5" />
          {!item.read ? (
            <span aria-hidden className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />
          ) : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={classNames('text-sm leading-6', item.read ? 'font-medium text-slate-600' : 'font-bold text-slate-800')}>
            {item.title}
          </span>
          {item.body ? (
            <span ref={bodyRef} className={classNames('line-clamp-2 text-xs leading-5', item.read ? 'text-slate-400' : 'text-slate-500')}>
              {item.body}
            </span>
          ) : null}
          {item.created_at ? (
            <time dateTime={item.created_at} title={formatFullDate(item.created_at)} className="text-[11px] text-slate-400">
              {formatRelative(item.created_at)}
            </time>
          ) : null}
        </span>
        {item.url ? (
          <ChevronIcon dir="left" className="mt-3 h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500" />
        ) : null}
      </button>
    </li>
  );
}

function NotificationDetail({ item, onBack, onAction }: { item: BellItem; onBack: () => void; onAction: () => void }) {
  return (
    <article className="flex flex-col gap-3 px-5 py-4">
      <button
        type="button"
        className="flex items-center gap-1 self-start rounded-lg py-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-700"
        onClick={onBack}
      >
        <ChevronIcon dir="right" className="h-4 w-4" />
        بازگشت
      </button>
      <h3 className="text-sm font-bold leading-6 text-slate-800">{item.title}</h3>
      {item.created_at ? (
        <time dateTime={item.created_at} className="text-[11px] text-slate-400">
          {formatFullDate(item.created_at)}
        </time>
      ) : null}
      <p className="whitespace-pre-line break-words text-sm leading-7 text-slate-600">{item.body}</p>
      {item.url ? (
        <button
          type="button"
          className="mt-2 w-full rounded-xl bg-primary py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
          onClick={onAction}
        >
          مشاهده
        </button>
      ) : null}
    </article>
  );
}

/** `icon` / `className` let a screen restyle the trigger (the profile screen draws it like its other bar icons). */
export default function NotificationBell({ icon, className }: { icon?: ReactNode; className?: string } = {}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useUserInfoStore(state => state.info);
  const isLogin = useUserInfoStore(state => state.isLogin);
  // Partner/university hosts are outside the notifications service's CORS list.
  const isPartnerSite = !!useCustomize(state => state.customize?.partnerKey);
  const [open, setOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  // A notification whose text was cut off in the list opens here in full.
  const [detail, setDetail] = useState<BellItem | null>(null);
  // «همه» is the site's inbox with support's notifications among it; «پشتیبانی» is only support's
  const [category, setCategory] = useState<'all' | 'support'>('all');

  const inbox = useQuery(inboxQueryKey, getInbox, {
    enabled: isLogin && !isPartnerSite,
    refetchOnWindowFocus: true,
    // New notifications show up without a reload; paused while the tab is hidden.
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  // support's own notifications live in its backend; a failure there never takes the site's inbox down
  const supportInbox = useQuery(supportInboxQueryKey, getSupportInbox, {
    enabled: isLogin && !isPartnerSite,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: false,
  });

  const markRead = useMutation(markInboxRead, {
    onSuccess: () => {
      void queryClient.invalidateQueries(inboxQueryKey);
    },
  });

  const markSupportRead = useMutation(markSupportInboxRead, {
    onSettled: () => {
      void queryClient.invalidateQueries(supportInboxQueryKey);
    },
  });

  const siteItems: BellItem[] = inbox.data?.items ?? [];
  const supportItems: BellItem[] = supportInbox.data ?? [];
  const allItems: BellItem[] =
    category === 'support'
      ? supportItems
      : [...siteItems, ...supportItems].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const unreadItems = allItems.filter(item => !item.read);
  const supportUnread = supportItems.filter(item => !item.read).length;
  const siteUnread = inbox.data?.unread_count ?? siteItems.filter(item => !item.read).length;
  const unreadCount = siteUnread + supportUnread;
  // Read notifications stay hidden until «مشاهده‌ی اعلان‌های قبلی».
  const readItems = allItems.filter(item => item.read);

  const openBell = useCallback(() => {
    setShowHistory(false);
    setDetail(null);
    setOpen(true);
    splunkInstance('dashboard').sendEvent({
      group: 'launcher_statistics',
      type: 'widget_features',
      event: {
        feature: 'notification',
        user_id: user?.id,
        is_doctor: user?.is_doctor,
      },
    });
  }, [user?.id, user?.is_doctor]);

  const handleItem = useCallback(
    async (item: BellItem, truncated: boolean) => {
      if (item.category === 'support') {
        // support marks all its notifications at once, not one
        if (!item.read) await Promise.allSettled([markSupportRead.mutateAsync()]);
      } else {
        // Wait for both before navigating so a full page load does not cancel them.
        await Promise.allSettled([recordInboxClick(item.id), item.read ? Promise.resolve() : markRead.mutateAsync(item.id)]);
      }
      if (truncated) {
        setDetail(item);
        return;
      }
      setOpen(false);
      if (item.url) openNotificationUrl(item.url, router);
    },
    [markRead, markSupportRead, router],
  );

  const markAll = useMutation(
    async () => {
      // «خواندن همه» in the support category touches support only; in «همه», everything
      const jobs: Promise<unknown>[] = [];
      if (category !== 'support') jobs.push(markAllInboxRead());
      if (supportUnread > 0) jobs.push(markSupportInboxRead());
      await Promise.all(jobs);
    },
    {
      onSettled: () => {
        void queryClient.invalidateQueries(inboxQueryKey);
        void queryClient.invalidateQueries(supportInboxQueryKey);
      },
    },
  );

  if (!isLogin || isPartnerSite) return null;

  return (
    <>
      <button
        type="button"
        aria-label="اعلان‌ها"
        className={className ?? 'relative flex h-8 w-8 items-center justify-center text-slate-700'}
        onClick={openBell}
      >
        {icon ?? <Bell size={22} strokeWidth={1.8} aria-hidden />}
        {unreadCount > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-medium leading-none text-white">
            {badgeLabel(unreadCount)}
          </span>
        ) : null}
      </button>

      <Modal name="notifications" isOpen={open} onClose={() => setOpen(false)} title="اعلان‌ها" noHeader bodyClassName="!p-0">
        <div className="flex max-h-[75vh] flex-col md:max-h-[70vh]" dir="rtl">
          <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-base font-bold text-slate-800">اعلان‌ها</h2>
            <div className="flex items-center gap-1">
              {unreadItems.length > 0 ? (
                <button
                  type="button"
                  className="rounded-lg px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/5 disabled:opacity-50"
                  disabled={markAll.isLoading}
                  onClick={() => markAll.mutate()}
                >
                  خواندن همه
                </button>
              ) : null}
              <button
                type="button"
                aria-label="بستن"
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100"
                onClick={() => setOpen(false)}
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>
          </header>

          {!detail ? (
            <div className="flex gap-2 border-b border-slate-100 px-5 py-2.5" role="tablist" aria-label="دسته‌بندی اعلان‌ها">
              {(
                [
                  { id: 'all', label: 'همه', badge: 0 },
                  { id: 'support', label: 'پشتیبانی', badge: supportUnread },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={category === tab.id}
                  className={classNames(
                    'flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors',
                    category === tab.id ? 'bg-primary text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                  )}
                  onClick={() => {
                    setCategory(tab.id);
                    setShowHistory(false);
                  }}
                >
                  {tab.label}
                  {tab.badge > 0 ? (
                    <span
                      className={classNames(
                        'flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none',
                        category === tab.id ? 'bg-white text-primary' : 'bg-red-500 text-white',
                      )}
                    >
                      {badgeLabel(tab.badge)}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}

          <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
            {detail ? (
              <NotificationDetail
                item={detail}
                onBack={() => setDetail(null)}
                onAction={() => {
                  setOpen(false);
                  if (detail.url) openNotificationUrl(detail.url, router);
                }}
              />
            ) : (category === 'support' ? supportInbox.isLoading : inbox.isLoading) ? (
              <ul aria-busy>
                {[0, 1, 2].map(key => (
                  <li key={key} className="flex gap-3 px-5 py-4">
                    <Skeleton w="2.5rem" h="2.5rem" rounded="full" className="shrink-0" />
                    <div className="flex flex-1 flex-col gap-2">
                      <Skeleton w="60%" h="0.875rem" rounded="md" />
                      <Skeleton w="90%" h="0.75rem" rounded="md" />
                      <Skeleton w="30%" h="0.625rem" rounded="md" />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <>
                {unreadItems.length > 0 ? (
                  <section aria-label="اعلان‌های جدید">
                    {showHistory ? <SectionLabel>جدید</SectionLabel> : null}
                    <ul className="divide-y divide-slate-100">
                      {unreadItems.map(item => (
                        <NotificationRow key={item.id} item={item} onSelect={handleItem} />
                      ))}
                    </ul>
                  </section>
                ) : (
                  <div className="flex flex-col items-center px-8 pb-6 pt-10 text-center">
                    <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/5 text-primary ring-1 ring-primary/10">
                      <BellCheckIcon className="h-6 w-6" />
                    </span>
                    <p className="text-sm font-semibold text-slate-800">اعلان جدیدی ندارید</p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      {readItems.length > 0
                        ? 'همه‌ی اعلان‌ها را خوانده‌اید.'
                        : category === 'support'
                        ? 'وقتی پشتیبانی به درخواست‌هایتان پاسخ بدهد، اینجا نمایش داده می‌شود.'
                        : 'اعلان‌هایی که برایتان ارسال شود اینجا نمایش داده می‌شود.'}
                    </p>
                  </div>
                )}

                {showHistory && readItems.length > 0 ? (
                  <section aria-label="اعلان‌های قبلی">
                    <SectionLabel>قبلی</SectionLabel>
                    <ul className="divide-y divide-slate-100">
                      {readItems.map(item => (
                        <NotificationRow key={item.id} item={item} onSelect={handleItem} />
                      ))}
                    </ul>
                  </section>
                ) : null}

                {!showHistory && readItems.length > 0 ? (
                  <div className="border-t border-slate-100 p-3">
                    <button
                      type="button"
                      className="w-full rounded-xl py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/5"
                      onClick={() => setShowHistory(true)}
                    >
                      مشاهده‌ی اعلان‌های قبلی
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
