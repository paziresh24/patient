import Button from '@/common/components/atom/button';
import { SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  BadgeCheck,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Check,
  CreditCard,
  Gift,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  Unlock,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import {
  SMS_GIFT_CREDIT_TOMAN,
  SMS_GIFT_LINE,
  activatePlus,
  fetchMyPlusSubscription,
  type MyPlusSubscription,
} from '../../../../lib/plus/plusClient';
import { DsDrawer } from '../DsDrawer';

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

/**
 * The top of both Pro pages, in the spirit of Telegram Premium / Apple: a large floating mark in a warm glow with a few
 * twinkling sparks, on the page background itself (no card), then the title. Motion stops for reduced-motion users.
 */
const SPARKS = [
  { top: '18%', left: '22%', size: 10, delay: '0s' },
  { top: '30%', left: '74%', size: 14, delay: '.6s' },
  { top: '62%', left: '16%', size: 8, delay: '1.2s' },
  { top: '12%', left: '58%', size: 7, delay: '1.8s' },
  { top: '58%', left: '82%', size: 9, delay: '.9s' },
];

export const ProHero = ({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) => (
  <section className="relative px-5 pb-5 pt-9 text-center">
    <style>{`
      @keyframes pro-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-6px) } }
      @keyframes pro-twinkle { 0%,100% { opacity: .15; transform: scale(.6) } 50% { opacity: 1; transform: scale(1) } }
      @media (prefers-reduced-motion: reduce) { .pro-anim { animation: none !important } }
    `}</style>
    <div
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-2 h-56 w-56 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(240,200,110,0.55)_0%,rgba(240,200,110,0.18)_45%,rgba(240,200,110,0)_70%)]"
    />
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-48">
      {SPARKS.map(spark => (
        <svg
          key={spark.top + spark.left}
          viewBox="0 0 24 24"
          width={spark.size}
          height={spark.size}
          className="pro-anim absolute fill-[#d9a93c]"
          style={{ top: spark.top, left: spark.left, animation: `pro-twinkle 2.6s ease-in-out ${spark.delay} infinite` }}
        >
          <path d="M12 0c.9 6.3 5.7 11.1 12 12-6.3.9-11.1 5.7-12 12-.9-6.3-5.7-11.1-12-12C6.3 11.1 11.1 6.3 12 0Z" />
        </svg>
      ))}
    </div>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img
      src={PLUS_MARK}
      alt=""
      width={104}
      height={104}
      className="pro-anim relative mx-auto h-[104px] w-[104px] rounded-[26px] object-contain shadow-[0_18px_40px_-8px_rgba(184,134,30,0.55)]"
      style={{ animation: 'pro-float 4s ease-in-out infinite' }}
    />
    <h1 className="relative mt-5 text-[26px] font-black leading-9 tracking-tight text-[#1c1c1e]">{title}</h1>
    {subtitle && <p className="relative mx-auto mt-1.5 max-w-[280px] text-[15px] leading-6 text-[#6e6e73]">{subtitle}</p>}
    {children}
  </section>
);

/** Telegram Premium's sequence of colours: every feature gets its own gradient tile. */
const TILE_GRADIENTS = [
  'from-[#f6a623] to-[#f2711c]',
  'from-[#f2556f] to-[#e8336d]',
  'from-[#b05cf0] to-[#7b4ef3]',
  'from-[#4f7cf7] to-[#3a5ef0]',
  'from-[#2ec5d3] to-[#1e9fe0]',
  'from-[#3cc96b] to-[#22a65a]',
];
const featureIcon = (title: string): LucideIcon =>
  /پیام|پیامک/.test(title) ? MessageSquareText : /گزارش|آمار/.test(title) ? BarChart3 : Sparkles;

export const GradientTile = ({ icon: Icon, index, gradient }: { icon: LucideIcon; index?: number; gradient?: string }) => (
  <span
    className={`relative flex h-[34px] w-[34px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-gradient-to-br text-white shadow-[0_4px_10px_-4px_rgba(0,0,0,0.35)] ${
      gradient ?? TILE_GRADIENTS[(index ?? 0) % TILE_GRADIENTS.length]
    }`}
  >
    <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-white/25 to-transparent" />
    <Icon size={19} strokeWidth={2.2} className="relative" aria-hidden />
  </span>
);

/**
 * Under the SMS feature on the subscription page: the gift credit and how much of it is spent. The spent part is
 * shown only when a real figure is known; until then only the credit itself is named.
 */
export const SmsCreditUsage = ({ used }: { used?: number | null }) => {
  const known = typeof used === 'number';
  const spent = known ? Math.min(SMS_GIFT_CREDIT_TOMAN, Math.max(0, used as number)) : 0;
  const left = SMS_GIFT_CREDIT_TOMAN - spent;
  return (
    <span className="mt-2.5 block rounded-[12px] bg-[#f7f7f9] px-3 py-2.5">
      <span className="flex items-baseline justify-between gap-2">
        <span className="whitespace-nowrap text-[12.5px] font-semibold text-[#1c1c1e]">شارژ رایگان پیامک</span>
        <span className="whitespace-nowrap text-[12.5px] font-bold text-[#8a6416]">
          {known ? `${digits.format(left)} تومان مانده` : `${digits.format(SMS_GIFT_CREDIT_TOMAN)} تومان`}
        </span>
      </span>
      {known && (
        <>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-black/[0.07]" aria-hidden>
            <span
              className="block h-full rounded-full bg-gradient-to-l from-[#c9952a] to-[#f0cd7a]"
              style={{ width: `${Math.round((left / SMS_GIFT_CREDIT_TOMAN) * 100)}%` }}
            />
          </span>
          <span className="mt-1.5 block text-[11.5px] text-[#8e8e93]">{`${digits.format(spent)} از ${digits.format(
            SMS_GIFT_CREDIT_TOMAN,
          )} تومان مصرف شده`}</span>
        </>
      )}
    </span>
  );
};

const isSmsFeature = (title: string) => /پیام|پیامک/.test(title);

/** What Pro includes: one card, each row a gradient tile, a title and its line of explanation. */
const ProFeatures = ({ features, smsUsage }: { features: MyPlusSubscription['features']; smsUsage?: React.ReactNode }) =>
  features.length ? (
    <div className="overflow-hidden rounded-[16px] bg-white">
      {features.map((feature, i) => (
        <div
          key={feature.title}
          className="relative flex items-start gap-3.5 px-4 py-3.5 after:absolute after:bottom-0 after:end-0 after:start-[64px] after:h-px after:bg-black/[0.07] last:after:hidden"
        >
          <GradientTile icon={featureIcon(feature.title)} index={i} />
          <span className="min-w-0 flex-1 pt-0.5">
            <span className="block text-[15.5px] font-bold leading-6 text-[#1c1c1e]">{feature.title}</span>
            {feature.description && <span className="mt-0.5 block text-[13px] leading-5 text-[#8e8e93]">{feature.description}</span>}
            {smsUsage && isSmsFeature(feature.title) && smsUsage}
          </span>
        </div>
      ))}
    </div>
  ) : null;

/** The page itself, for a given subscription — no network here, so it can be shown and tested on its own. */
export const PlusSubscriptionView = ({ data, now = Date.now() / 1000 }: { data: MyPlusSubscription; now?: number }) => {
  const sub = data.subscription;
  if (!sub) return null;
  const total = Math.max(1, sub.ends - sub.started);
  // Full on the first day, shrinking as the days go by.
  const left = Math.min(1, Math.max(0, (sub.ends - now) / total));
  const days = sub.remaining_days > 0 ? sub.remaining_days : 1;

  return (
    <div className="flex flex-col gap-4 pb-4">
      <ProHero title="اشتراک پرو">
        <span className="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-[13px] font-semibold text-emerald-600">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
          فعال
        </span>
      </ProHero>

      <div className="rounded-[16px] bg-white px-5 py-4 text-center">
        <p className="text-[34px] font-black leading-10 text-[#1c1c1e]">
          {digits.format(days)} <span className="text-[15px] font-semibold text-[#8e8e93]">روز مانده</span>
        </p>
        <div className="mx-auto mt-3 h-2 max-w-[280px] overflow-hidden rounded-full bg-black/[0.07]" aria-hidden>
          <div
            className="h-full rounded-full bg-gradient-to-l from-[#c9952a] to-[#f0cd7a]"
            style={{ width: `${Math.round(left * 100)}%` }}
          />
        </div>
      </div>

      {data.features.length > 0 && (
        <div>
          <h3 className="px-4 pb-2 text-[13px] font-semibold text-[#8e8e93]">امکانات شما</h3>
          <ProFeatures features={data.features} smsUsage={<SmsCreditUsage used={data.sms_used_toman} />} />
        </div>
      )}

      <SettingsSection title="اطلاعات اشتراک" dividers={false}>
        <SettingsRow icon={CalendarDays} iconColor="bg-blue-500" title="شروع" value={planDay(sub.started)} />
        <SettingsRow icon={CalendarCheck} iconColor="bg-orange-500" title="پایان" value={planDay(sub.ends, true)} />
        {!sub.free && <SettingsRow icon={BadgeCheck} iconColor="bg-amber-500" title="نوع اشتراک" value={planKind(sub)} />}
        {!sub.free && (
          <SettingsRow icon={RefreshCw} iconColor="bg-green-500" title="تمدید خودکار" value={sub.auto_renew ? 'روشن' : 'خاموش'} />
        )}
        {!sub.free && sub.paid_amount != null && (
          <SettingsRow icon={Wallet} iconColor="bg-violet-500" title="مبلغ پرداخت‌شده" value={`${digits.format(sub.paid_amount)} تومان`} />
        )}
      </SettingsSection>
    </div>
  );
};

/** «۲٬۰۰۰٬۰۰۰ تومان ماهانه» / «… برای ۳ ماه» — the price of the shortest plan, as the catalog has it. */
export const planPrice = (plan: { months: number; amount: number }) =>
  `${digits.format(plan.amount)} تومان ${plan.months === 1 ? 'ماهانه' : `برای ${digits.format(plan.months)} ماه`}`;

/** «۲۰۰ هزار تومان شارژ رایگان پیامک» — what is said about SMS cost for now. */
export const smsGift = () => SMS_GIFT_LINE;

/**
 * The free period told as a dated sequence (today → gift until the day → the price after), so nobody reads Pro as
 * a free product: it is a paid subscription that Paziresh24 gives as a gift until a date.
 */
export const PlusGiftTimeline = ({ until }: { until: number }) => {
  // No subscription price is named for now; the last step only says the subscription goes on as a paid one.
  const steps: Array<{ icon: LucideIcon; when: string; what: string; future?: boolean }> = [
    { icon: Unlock, when: 'امروز', what: `همهٔ امکانات پرو، همراه با ${smsGift()}` },
    { icon: Gift, when: `تا ${planDay(until, true)}`, what: 'هدیهٔ پذیرش۲۴؛ پرداختی ندارید' },
    { icon: CreditCard, when: `از ${planDay(until)}`, what: 'ادامه با خرید اشتراک', future: true },
  ];
  return (
    <div>
      <h3 className="px-4 pb-2 text-[13px] font-semibold text-[#8e8e93]">هدیهٔ پذیرش۲۴</h3>
      <ol className="rounded-[16px] bg-white px-4 py-4">
        {steps.map(({ icon: Icon, when, what, future }, i) => (
          <li key={when} className="relative flex gap-3.5 pb-5 last:pb-0">
            {i < steps.length - 1 && (
              <span
                aria-hidden
                className="absolute start-[16px] top-[38px] h-[calc(100%-38px)] w-[2px] rounded-full bg-gradient-to-b from-[#e9c46a] to-[#f3e2b3]"
              />
            )}
            <span
              className={
                future
                  ? 'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border-2 border-[#e2c47a] bg-white text-[#b8861e]'
                  : 'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#e9c46a] to-[#c9952a] text-white shadow-[0_4px_10px_-4px_rgba(184,134,30,0.7)]'
              }
            >
              <Icon size={17} strokeWidth={2.3} aria-hidden />
            </span>
            <span className="min-w-0 flex-1 pt-0.5">
              <span className="block text-[15.5px] font-bold leading-6 text-[#1c1c1e]">{when}</span>
              <span className="block text-[13px] leading-5 text-[#8e8e93]">{what}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
};

/**
 * For someone without a running subscription: what Pro includes, how the gift period works, and the app's primary
 * button kept at the bottom on a frosted bar (like Telegram Premium), with the price in one line under it (like Apple).
 */
export const PlusIntroView = ({ data, onActivate, busy = false }: { data: MyPlusSubscription; onActivate: () => void; busy?: boolean }) => {
  return (
    <div className="flex flex-col gap-4">
      <ProHero title="اشتراک پرو" subtitle="پرو چه امکاناتی دارد؟" />

      <ProFeatures features={data.features} />

      {data.promo_until ? <PlusGiftTimeline until={data.promo_until} /> : null}

      <div className="sticky bottom-0 -mx-3 mt-1 bg-[#F2F2F2]/85 px-3 pb-4 pt-3 backdrop-blur-xl">
        <Button block size="lg" loading={busy} onClick={onActivate}>
          {data.promo_until ? 'فعال‌سازی اشتراک' : 'دریافت اشتراک پرو'}
        </Button>
      </div>
    </div>
  );
};

/** The small gold «پرو» mark Telegram puts next to a Premium feature's name. */
export const ProBadge = () => (
  <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-br from-[#e9c46a] to-[#c9952a] px-2 py-[1px] align-middle text-[11px] font-bold leading-[18px] text-white">
    <svg viewBox="0 0 24 24" width={10} height={10} className="fill-white" aria-hidden>
      <path d="M12 0c.9 6.3 5.7 11.1 12 12-6.3.9-11.1 5.7-12 12-.9-6.3-5.7-11.1-12-12C6.3 11.1 11.1 6.3 12 0Z" />
    </svg>
    پرو
  </span>
);

/**
 * Shown once activation succeeds during the gift period: an Apple-style receipt of what was activated, totalling
 * zero, and the one place that says it is Paziresh24's gift — said after the fact, not as a sales line under the button.
 */
export const ProGiftReceipt = ({ until, onDone }: { until: number; onDone: () => void }) => (
  <div className="flex flex-col items-center px-6 pb-6 pt-7 text-center">
    <style>{`@keyframes pro-pop { 0% { opacity: 0; transform: scale(.5) } 70% { opacity: 1; transform: scale(1.08) } 100% { transform: none } } @media (prefers-reduced-motion: reduce) { .pro-pop { animation: none !important } }`}</style>
    <span
      className="pro-pop flex h-14 w-14 items-center justify-center rounded-full bg-[#34c759] text-white"
      style={{ animation: 'pro-pop .45s cubic-bezier(.2,.8,.3,1) both' }}
    >
      <Check size={30} strokeWidth={3} aria-hidden />
    </span>
    <h2 className="mt-3 text-[20px] font-black leading-8 text-[#1c1c1e]">اشتراک پرو فعال شد</h2>

    <dl className="mt-5 w-full max-w-[340px] rounded-[14px] bg-[#f2f2f7] px-4 text-[14.5px]">
      <div className="flex items-center justify-between py-3">
        <dt className="text-[#1c1c1e]">اشتراک پرو</dt>
        <dd className="text-[#6e6e73]">{`تا ${planDay(until, true)}`}</dd>
      </div>
      <div className="flex items-center justify-between border-t border-black/[0.06] py-3">
        <dt className="text-[#1c1c1e]">شارژ پیامک</dt>
        <dd className="text-[#6e6e73]">{`${digits.format(SMS_GIFT_CREDIT_TOMAN)} تومان`}</dd>
      </div>
      <div className="flex items-center justify-between border-t border-black/[0.06] py-3 font-bold">
        <dt className="text-[#1c1c1e]">مبلغ پرداختی</dt>
        <dd className="text-[#1c1c1e]">{`${digits.format(0)} تومان`}</dd>
      </div>
    </dl>

    <p className="mt-4 inline-flex items-center gap-1.5 text-[14.5px] font-bold text-[#8a6416]">
      <Gift size={17} strokeWidth={2.3} aria-hidden />
      این هدیهٔ پذیرش۲۴ به شماست
    </p>

    <div className="mt-5 w-full max-w-[340px]">
      <Button block size="lg" onClick={onDone}>
        باشه
      </Button>
    </div>
  </div>
);

/**
 * Telegram's way of saying «this needs Premium»: tapping a locked feature opens a sheet about THAT feature — its
 * glowing icon, one line on what it does, a preview of it, and one button that takes Pro there and then.
 * `onActivated` runs once Pro is active (e.g. to switch on what was tapped); no toast.
 */
export const ProFeatureSheet = ({
  open,
  onOpenChange,
  icon: Icon,
  title,
  description,
  preview,
  gift,
  promoUntil,
  onActivated,
  onMore,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: LucideIcon;
  title: string;
  description: string;
  /** What the feature looks like in use (Telegram shows the feature itself, not a description of it). */
  preview?: React.ReactNode;
  /** A perk that comes with it, shown as a gold gift line. */
  gift?: string;
  promoUntil?: number | null;
  onActivated: () => void;
  onMore?: () => void;
}) => {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(false);
  const finish = () => {
    setReceipt(false);
    onOpenChange(false);
    onActivated();
  };
  const activate = async () => {
    setBusy(true);
    try {
      if (await activatePlus()) {
        await Promise.all([
          queryClient.invalidateQueries(['plus-subscription']),
          queryClient.invalidateQueries(['plus-subscription-page']),
        ]);
        // During the gift period the receipt says it was a gift; after it, the SDK's own invoice already did.
        if (promoUntil) setReceipt(true);
        else finish();
      }
    } catch {
      /* nothing changed; the button can be tapped again */
    } finally {
      setBusy(false);
    }
  };
  return (
    <DsDrawer
      open={open}
      onOpenChange={next => (!next && receipt ? finish() : onOpenChange(next))}
      title={title}
      description={description}
      className="!p-0"
    >
      {receipt && promoUntil ? (
        <div className="pb-[env(safe-area-inset-bottom)]">
          <ProGiftReceipt until={promoUntil} onDone={finish} />
        </div>
      ) : (
        <div className="flex flex-col pb-[env(safe-area-inset-bottom)]">
          <style>{`@keyframes pro-twinkle { 0%,100% { opacity: .15; transform: scale(.6) } 50% { opacity: 1; transform: scale(1) } } @media (prefers-reduced-motion: reduce) { .pro-anim { animation: none !important } }`}</style>
          {/* The stage: a warm glow rising from the bottom (white at the top, so it meets the sheet's handle with no seam)
            and the feature shown on a phone that comes up from below, as Telegram Premium does. */}
          <div className="relative h-[232px] overflow-hidden bg-[radial-gradient(70%_75%_at_50%_80%,#f5d68c_0%,#fbe8bd_40%,#fef6e6_65%,#ffffff_90%)]">
            <div aria-hidden className="pointer-events-none absolute inset-0">
              {SPARKS.map(spark => (
                <svg
                  key={spark.top + spark.left}
                  viewBox="0 0 24 24"
                  width={spark.size}
                  height={spark.size}
                  className="pro-anim absolute fill-[#d9a93c]"
                  style={{ top: spark.top, left: spark.left, animation: `pro-twinkle 2.6s ease-in-out ${spark.delay} infinite` }}
                >
                  <path d="M12 0c.9 6.3 5.7 11.1 12 12-6.3.9-11.1 5.7-12 12-.9-6.3-5.7-11.1-12-12C6.3 11.1 11.1 6.3 12 0Z" />
                </svg>
              ))}
            </div>
            <div className="absolute bottom-[-40px] left-1/2 w-[236px] -translate-x-1/2 rounded-[34px] bg-[#1c1c1e] p-[7px] shadow-[0_18px_40px_-10px_rgba(120,80,10,0.55)]">
              <div className="h-[208px] overflow-hidden rounded-[27px] bg-white">
                <div className="flex flex-col items-center gap-1 border-b border-black/[0.06] bg-[#f7f7f9] pb-2 pt-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#f0cd7a] to-[#c9952a] text-white">
                    <Icon size={16} strokeWidth={2.3} aria-hidden />
                  </span>
                  <span className="text-[11px] font-semibold text-[#1c1c1e]">پذیرش۲۴</span>
                </div>
                <div className="px-2.5 py-2.5">{preview}</div>
              </div>
            </div>
            {/* The phone sinks into the sheet instead of ending at a hard line. */}
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-white to-transparent" />
          </div>

          <div className="px-6 pb-6 pt-5 text-center">
            <ProBadge />
            <h2 className="mt-2 text-[22px] font-black leading-8 text-[#1c1c1e]">{title}</h2>
            <p className="mx-auto mt-1 max-w-[300px] text-[14.5px] leading-6 text-[#6e6e73]">{description}</p>

            {gift && (
              <p className="mx-auto mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#fff4d9] px-3.5 py-1.5 text-[13.5px] font-bold text-[#8a6416]">
                <Gift size={16} strokeWidth={2.3} aria-hidden />
                {gift}
              </p>
            )}

            <div className="mx-auto mt-5 max-w-[340px]">
              <Button block size="lg" loading={busy} onClick={activate}>
                {promoUntil ? 'فعال‌سازی اشتراک پرو' : 'دریافت اشتراک پرو'}
              </Button>
              {onMore && (
                <button type="button" onClick={onMore} className="mt-1.5 py-1 text-[14px] font-semibold text-primary active:opacity-70">
                  همهٔ امکانات پرو
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </DsDrawer>
  );
};

/** Profile settings → «اشتراک پرو». */
export const PlusSubscriptionPanel = (_props: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const query = useQuery(['plus-subscription-page'], fetchMyPlusSubscription, { retry: false, staleTime: 0 });
  const [busy, setBusy] = useState(false);
  const [receiptUntil, setReceiptUntil] = useState<number | null>(null);
  const receipt = (
    <DsDrawer open={!!receiptUntil} onOpenChange={next => !next && setReceiptUntil(null)} title="اشتراک پرو فعال شد" className="!p-0">
      {receiptUntil ? (
        <div className="pb-[env(safe-area-inset-bottom)]">
          <ProGiftReceipt until={receiptUntil} onDone={() => setReceiptUntil(null)} />
        </div>
      ) : null}
    </DsDrawer>
  );
  if (!query.data) {
    return (
      <SettingsSection footer={query.isLoading ? undefined : 'اشتراک پرو در دسترس نیست.'}>
        <SettingsRow title={query.isLoading ? 'در حال دریافت…' : 'اشتراک پرو'} />
      </SettingsSection>
    );
  }
  if (query.data.active && query.data.subscription)
    return (
      <>
        <PlusSubscriptionView data={query.data} />
        {receipt}
      </>
    );

  const activate = async () => {
    setBusy(true);
    try {
      // Straight activation: the gift subscription during the gift period, the SDK's invoice after it.
      const until = query.data?.promo_until ?? null;
      if (await activatePlus()) {
        await Promise.all([
          queryClient.invalidateQueries(['plus-subscription']),
          queryClient.invalidateQueries(['plus-subscription-page']),
        ]);
        if (until) setReceiptUntil(until);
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
