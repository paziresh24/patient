import { SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { fetchMyPlusSubscription, type MyPlusSubscription } from '../../../../lib/plus/plusClient';

/** The doctor's own Plus subscription; null while loading, when Plus is unreachable, or when there is none running. */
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

/** Short line for the menu row under «اشتراک پلاس». */
export const plusRowSubtitle = (sub: NonNullable<MyPlusSubscription['subscription']>) =>
  sub.free ? `رایگان تا ${planDay(sub.ends, true)}` : `فعال تا ${planDay(sub.ends, true)}`;

const planKind = (sub: NonNullable<MyPlusSubscription['subscription']>) =>
  sub.free ? 'رایگان' : sub.months ? `${digits.format(sub.months)} ماهه` : 'پلاس';

/** The page itself, for a given subscription — no network here, so it can be shown and tested on its own. */
export const PlusSubscriptionView = ({ data, now = Date.now() / 1000 }: { data: MyPlusSubscription; now?: number }) => {
  const sub = data.subscription;
  if (!sub) return null;
  const total = Math.max(1, sub.ends - sub.started);
  const used = Math.min(1, Math.max(0, (now - sub.started) / total));
  const left = sub.remaining_days;
  const lastDay = planDay(sub.ends, true);

  return (
    <div className="flex flex-col gap-3">
      <section className="overflow-hidden rounded-[14px] bg-white px-5 pb-5 pt-6 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PLUS_MARK} alt="" width={64} height={64} className="mx-auto h-16 w-16 object-contain" />
        <h2 className="mt-3 text-[17px] font-extrabold leading-7 text-[#222]">پذیرش۲۴ پلاس</h2>
        <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[12.5px] font-semibold text-emerald-600">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
          فعال
        </span>
        <p className="mt-4 text-[30px] font-extrabold leading-9 text-[#222]">
          {left > 0 ? digits.format(left) : '۱'} <span className="text-[15px] font-semibold text-[#6b6b6b]">روز مانده</span>
        </p>
        <p className="mt-1 text-[13px] leading-5 text-[#767c86]">تا پایان {lastDay}</p>
        <div className="mx-auto mt-4 h-1.5 max-w-[260px] overflow-hidden rounded-full bg-black/[0.07]" aria-hidden>
          <div className="h-full rounded-full bg-gradient-to-l from-[#c9952a] to-[#e9c46a]" style={{ width: `${Math.round(used * 100)}%` }} />
        </div>
      </section>

      <SettingsSection title="اطلاعات اشتراک" footer={sub.free ? `این اشتراک تا ${lastDay} رایگان است. بعد از آن خودکار تمام می‌شود و هزینه‌ای از شما کم نمی‌شود.` : undefined}>
        <SettingsRow title="نوع اشتراک" value={planKind(sub)} />
        <SettingsRow title="شروع" value={planDay(sub.started)} />
        <SettingsRow title="پایان" value={lastDay} />
        {!sub.free && <SettingsRow title="تمدید خودکار" value={sub.auto_renew ? 'روشن' : 'خاموش'} />}
        {!sub.free && sub.paid_amount != null && <SettingsRow title="مبلغ پرداخت‌شده" value={`${digits.format(sub.paid_amount)} تومان`} />}
      </SettingsSection>

      {data.features.length > 0 && (
        <SettingsSection title="امکانات شما">
          {data.features.map(feature => (
            <div key={feature.title} className="flex items-start gap-3 px-[18px] py-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                <Check size={13} strokeWidth={3} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] leading-6 text-[#222]">{feature.title}</span>
                {feature.description && <span className="mt-0.5 block text-[12.5px] leading-[19px] text-[#767c86]">{feature.description}</span>}
              </span>
            </div>
          ))}
        </SettingsSection>
      )}
    </div>
  );
};

/** Profile settings → «اشتراک پلاس». */
export const PlusSubscriptionPanel = (_props: { onClose: () => void }) => {
  const query = useQuery(['plus-subscription-page'], fetchMyPlusSubscription, { retry: false, staleTime: 0 });
  if (!query.data) {
    return (
      <SettingsSection footer={query.isLoading ? undefined : 'اشتراک فعالی پیدا نشد.'}>
        <SettingsRow title={query.isLoading ? 'در حال دریافت…' : 'اشتراک پلاس ندارید'} />
      </SettingsSection>
    );
  }
  return <PlusSubscriptionView data={query.data} />;
};

export default PlusSubscriptionPanel;
