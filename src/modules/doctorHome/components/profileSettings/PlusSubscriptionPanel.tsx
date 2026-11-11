import Button from '@/common/components/atom/button';
import { SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { BadgeCheck, CalendarCheck, CalendarDays, Check, ChevronLeft, RefreshCw, Wallet } from 'lucide-react';
import { fetchMyPlusSubscription, requirePlusUpgrade, type MyPlusSubscription } from '../../../../lib/plus/plusClient';

/** The doctor's own Pro (Plus) subscription, running or not; null while loading, logged out, or when Plus is unreachable. */
export const usePlusSubscription = () => {
  const userId = useUserInfoStore(state => state.info?.id);
  return useQuery(['plus-subscription', userId], fetchMyPlusSubscription, {
    enabled: !!userId,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
};

const PLUS_MARK = 'https://plus.paziresh24.com/sdk/plus-mark.webp';
const digits = new Intl.NumberFormat('fa-IR');

/** «۳۰ آذر ۱۴۰۵». `endsAt` is the instant the subscription stops (00:00 of the next day), so show the day before it. */
export const planDay = (unix: number, isEnd = false) =>
  new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Tehran' }).format(
    new Date((isEnd ? unix - 1 : unix) * 1000),
  );

const planKind = (sub: NonNullable<MyPlusSubscription['subscription']>) =>
  sub.free ? 'رایگان' : sub.months ? `${digits.format(sub.months)} ماهه` : 'پرو';

/** The page itself, for a given subscription — no network here, so it can be shown and tested on its own. */
export const PlusSubscriptionView = ({ data, now = Date.now() / 1000 }: { data: MyPlusSubscription; now?: number }) => {
  const sub = data.subscription;
  if (!sub) return null;
  const total = Math.max(1, sub.ends - sub.started);
  // Full on the first day, shrinking as the days go by.
  const left = Math.min(1, Math.max(0, (sub.ends - now) / total));
  const days = sub.remaining_days > 0 ? sub.remaining_days : 1;

  return (
    <div className="flex flex-col gap-3">
      <section className="overflow-hidden rounded-[20px] bg-gradient-to-b from-[#fff3d1] via-[#fff9ea] to-white px-5 pb-6 pt-7 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PLUS_MARK} alt="" width={72} height={72} className="mx-auto h-[72px] w-[72px] rounded-[18px] object-contain shadow-[0_8px_24px_rgba(201,149,42,0.35)]" />
        <h2 className="mt-3 text-[18px] font-extrabold leading-7 text-[#222]">پذیرش۲۴ پرو</h2>
        <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-[12.5px] font-semibold text-emerald-600">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
          فعال
        </span>
        <p className="mt-5 text-[34px] font-extrabold leading-10 text-[#222]">
          {digits.format(days)} <span className="text-[15px] font-semibold text-[#6b6b6b]">روز مانده</span>
        </p>
        <div className="mx-auto mt-4 h-2.5 max-w-[280px] overflow-hidden rounded-full bg-black/[0.08]" aria-hidden>
          <div className="h-full rounded-full bg-gradient-to-l from-[#c9952a] to-[#e9c46a]" style={{ width: `${Math.round(left * 100)}%` }} />
        </div>
      </section>

      {data.features.length > 0 && (
        <SettingsSection title="امکانات شما" dividers={false}>
          {data.features.map(feature => (
            <div key={feature.title} className="flex items-start gap-3 px-[18px] py-3.5">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#c9952a] to-[#e9c46a] text-white">
                <Check size={14} strokeWidth={3} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-6 text-[#222]">{feature.title}</span>
                {feature.description && <span className="mt-0.5 block text-[12.5px] leading-[19px] text-[#767c86]">{feature.description}</span>}
              </span>
            </div>
          ))}
        </SettingsSection>
      )}

      <SettingsSection title="اطلاعات اشتراک" dividers={false}>
        <SettingsRow icon={CalendarDays} iconColor="bg-blue-500" title="شروع" value={planDay(sub.started)} />
        <SettingsRow icon={CalendarCheck} iconColor="bg-orange-500" title="پایان" value={planDay(sub.ends, true)} />
        {!sub.free && <SettingsRow icon={BadgeCheck} iconColor="bg-amber-500" title="نوع اشتراک" value={planKind(sub)} />}
        {!sub.free && <SettingsRow icon={RefreshCw} iconColor="bg-green-500" title="تمدید خودکار" value={sub.auto_renew ? 'روشن' : 'خاموش'} />}
        {!sub.free && sub.paid_amount != null && (
          <SettingsRow icon={Wallet} iconColor="bg-violet-500" title="مبلغ پرداخت‌شده" value={`${digits.format(sub.paid_amount)} تومان`} />
        )}
      </SettingsSection>
    </div>
  );
};

/**
 * The settings entry for Pro, drawn as its own warm-gold card so it stands out from the plain rows (like Telegram
 * Premium): members see a green «فعال» mark, everyone else is invited.
 */
export const PlusPromoCard = ({ data, onClick }: { data: MyPlusSubscription; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="press flex w-full items-center gap-3 rounded-[14px] border border-[#f1e3b9] bg-gradient-to-l from-[#ffeeba] via-[#fff6dd] to-white px-4 py-3.5 text-start"
  >
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={PLUS_MARK} alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-[12px] object-contain shadow-[0_4px_14px_rgba(201,149,42,0.35)]" />
    <span className="min-w-0 flex-1">
      <span className="block text-[16px] font-extrabold leading-6 text-[#222]">اشتراک پذیرش۲۴ پرو</span>
      <span className="mt-0.5 block text-[13px] leading-5 text-[#7a6a3a]">
        {data.active ? 'مشاهده اشتراک و امکانات پرو' : data.promo_until ? 'فعال‌سازی رایگان' : 'مشاهده امکانات پرو'}
      </span>
    </span>
    {data.active ? (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[12px] font-semibold text-emerald-600">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
        فعال
      </span>
    ) : (
      <ChevronLeft size={20} className="shrink-0 text-[#b08a2e]" aria-hidden />
    )}
  </button>
);

/**
 * For someone without a running subscription: what Pro includes and a button to get it — the same primary button as
 * the rest of the app, kept at the bottom of the screen while the list scrolls (like Telegram Premium).
 */
export const PlusIntroView = ({
  data,
  onActivate,
  busy = false,
}: {
  data: MyPlusSubscription;
  onActivate: () => void;
  busy?: boolean;
}) => (
  <div className="flex flex-col gap-3">
    <section className="overflow-hidden rounded-[20px] bg-gradient-to-b from-[#fff3d1] via-[#fff9ea] to-white px-5 pb-7 pt-7 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={PLUS_MARK} alt="" width={96} height={96} className="mx-auto h-24 w-24 rounded-[24px] object-contain shadow-[0_10px_30px_rgba(201,149,42,0.4)]" />
      <h2 className="mt-4 text-[22px] font-extrabold leading-8 text-[#222]">پذیرش۲۴ پرو</h2>
      <p className="mt-1 text-[14px] leading-6 text-[#6b6b6b]">پرو چه امکاناتی دارد؟</p>
    </section>

    {data.features.length > 0 && (
      <SettingsSection title="امکانات پرو" dividers={false}>
        {data.features.map(feature => (
          <div key={feature.title} className="flex items-start gap-3 px-[18px] py-3.5">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#c9952a] to-[#e9c46a] text-white">
              <Check size={14} strokeWidth={3} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold leading-6 text-[#222]">{feature.title}</span>
              {feature.description && <span className="mt-0.5 block text-[12.5px] leading-[19px] text-[#767c86]">{feature.description}</span>}
            </span>
          </div>
        ))}
      </SettingsSection>
    )}

    <div className="sticky bottom-0 -mx-1 bg-gradient-to-t from-[#F2F2F2] via-[#F2F2F2] to-transparent px-1 pb-4 pt-5">
      <Button block size="lg" loading={busy} onClick={onActivate}>
        {data.promo_until ? 'فعال‌سازی رایگان' : 'دریافت اشتراک پرو'}
      </Button>
    </div>
  </div>
);

/** Profile settings → «اشتراک پرو». */
export const PlusSubscriptionPanel = (_props: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const query = useQuery(['plus-subscription-page'], fetchMyPlusSubscription, { retry: false, staleTime: 0 });
  const [busy, setBusy] = useState(false);
  if (!query.data) {
    return (
      <SettingsSection footer={query.isLoading ? undefined : 'اشتراک پرو در دسترس نیست.'}>
        <SettingsRow title={query.isLoading ? 'در حال دریافت…' : 'اشتراک پرو'} />
      </SettingsSection>
    );
  }
  if (query.data.active && query.data.subscription) return <PlusSubscriptionView data={query.data} />;

  const activate = async () => {
    setBusy(true);
    try {
      // The same paywall as everywhere else: free activation during the free period, payment later.
      if (await requirePlusUpgrade()) {
        await Promise.all([queryClient.invalidateQueries(['plus-subscription']), queryClient.invalidateQueries(['plus-subscription-page'])]);
      }
    } catch {
      /* the paywall already told the person what went wrong */
    } finally {
      setBusy(false);
    }
  };
  return <PlusIntroView data={query.data} onActivate={activate} busy={busy} />;
};

export default PlusSubscriptionPanel;
