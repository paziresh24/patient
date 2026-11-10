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

const planKind = (sub: NonNullable<MyPlusSubscription['subscription']>) =>
  sub.free ? 'رایگان' : sub.months ? `${digits.format(sub.months)} ماهه` : 'پلاس';

const RING = 148;
const STROKE = 10;
const RADIUS = (RING - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The page itself, for a given subscription — no network here, so it can be shown and tested on its own. */
export const PlusSubscriptionView = ({ data, now = Date.now() / 1000 }: { data: MyPlusSubscription; now?: number }) => {
  const sub = data.subscription;
  if (!sub) return null;
  const total = Math.max(1, sub.ends - sub.started);
  const left = Math.min(1, Math.max(0, (sub.ends - now) / total));
  const days = sub.remaining_days > 0 ? sub.remaining_days : 1;

  return (
    <div className="flex flex-col gap-3">
      <section className="overflow-hidden rounded-[20px] bg-gradient-to-b from-[#fff3d1] via-[#fff9ea] to-white px-5 pb-7 pt-7 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PLUS_MARK} alt="" width={72} height={72} className="mx-auto h-[72px] w-[72px] rounded-[18px] object-contain shadow-[0_8px_24px_rgba(201,149,42,0.35)]" />
        <h2 className="mt-3 text-[18px] font-extrabold leading-7 text-[#222]">پذیرش۲۴ پلاس</h2>
        <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-[12.5px] font-semibold text-emerald-600">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
          فعال
        </span>

        <div className="relative mx-auto mt-6 flex items-center justify-center" style={{ width: RING, height: RING }}>
          <svg width={RING} height={RING} className="-rotate-90" aria-hidden>
            <defs>
              <linearGradient id="plus-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#c9952a" />
                <stop offset="100%" stopColor="#f0cd7a" />
              </linearGradient>
            </defs>
            <circle cx={RING / 2} cy={RING / 2} r={RADIUS} fill="none" stroke="rgba(0,0,0,0.07)" strokeWidth={STROKE} />
            <circle
              cx={RING / 2}
              cy={RING / 2}
              r={RADIUS}
              fill="none"
              stroke="url(#plus-ring)"
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - left)}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[40px] font-extrabold leading-[44px] text-[#222]">{digits.format(days)}</span>
            <span className="text-[14px] font-semibold text-[#6b6b6b]">روز مانده</span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-[14px] border border-[#f1e3b9] bg-white px-3 py-3">
            <p className="text-[12.5px] text-[#767c86]">شروع</p>
            <p className="mt-0.5 text-[15px] font-bold text-[#222]">{planDay(sub.started)}</p>
          </div>
          <div className="rounded-[14px] border border-[#f1e3b9] bg-white px-3 py-3">
            <p className="text-[12.5px] text-[#767c86]">پایان</p>
            <p className="mt-0.5 text-[15px] font-bold text-[#222]">{planDay(sub.ends, true)}</p>
          </div>
        </div>
      </section>

      {!sub.free && (
        <SettingsSection>
          <SettingsRow title="نوع اشتراک" value={planKind(sub)} />
          <SettingsRow title="تمدید خودکار" value={sub.auto_renew ? 'روشن' : 'خاموش'} />
          {sub.paid_amount != null && <SettingsRow title="مبلغ پرداخت‌شده" value={`${digits.format(sub.paid_amount)} تومان`} />}
        </SettingsSection>
      )}

      {data.features.length > 0 && (
        <SettingsSection title="امکانات شما">
          {data.features.map(feature => (
            <div key={feature.title} className="flex items-center gap-3 px-[18px] py-3.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#c9952a] to-[#e9c46a] text-white">
                <Check size={14} strokeWidth={3} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 text-[15px] font-semibold leading-6 text-[#222]">{feature.title}</span>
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
