import classNames from '@/common/utils/classNames';
import Button from '@/common/components/atom/button';
import { SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  CreditCard,
  Gift,
  MessageCircleQuestion,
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
import toast from 'react-hot-toast';
import { useRouter } from 'next/router';
import { getSmsRules, smsRulesQueryKey } from '../../apis/appointmentNotifications';
import { Pro24Burst } from './Pro24Burst';
import { Pro24Mark, ProHeroBadge, SPARK_PATH, SparkField } from './Sparkles';
import { GiftBoxAnimation, preloadGiftBox } from './GiftBoxAnimation';
import { PartyPopperAnimation, preloadPartyPopper } from './PartyPopperAnimation';
import { ConfettiRain } from './ConfettiRain';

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
export const ProHero = ({
  title,
  subtitle,
  children,
  celebrate = 0,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  /** changes to play the «you are Pro now» burst on the logo once */
  celebrate?: number;
}) => (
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
    <div className="pointer-events-none absolute inset-x-0 top-0 h-48">
      <SparkField count={8} clear={34} />
    </div>
    {celebrate ? (
      <span
        className="pro-anim relative mx-auto block h-[104px] w-[104px] drop-shadow-[0_18px_28px_rgba(184,134,30,0.45)]"
        style={{ animation: 'pro-float 4s ease-in-out infinite' }}
      >
        <Pro24Burst key={celebrate} className="h-full w-full" />
      </span>
    ) : (
      <span className="relative mx-auto flex h-[104px] items-center justify-center">
        <ProHeroBadge />
      </span>
    )}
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

/** One row of the subscription page: a quiet gold-tinted icon, a title with an optional line under it, a value. */
const ProRow = ({
  icon: Icon,
  title,
  detail,
  value,
  onClick,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  detail?: string;
  value?: React.ReactNode;
  onClick?: () => void;
  children?: React.ReactNode;
}) => {
  const Tag = onClick ? 'button' : 'div';
  return (
  <Tag
    type={onClick ? 'button' : undefined}
    onClick={onClick}
    className={classNames(
      'relative flex min-h-[52px] w-full gap-3 px-4 py-3 text-start after:absolute after:bottom-0 after:end-0 after:h-px after:bg-black/[0.07] last:after:hidden',
      Icon ? 'after:start-[60px]' : 'after:start-4',
      children || detail ? 'items-start' : 'items-center',
      onClick && 'transition-colors active:bg-black/[0.04]',
    )}
  >
    {Icon && (
      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] bg-[#f7efdc] text-[#a8791a]">
        <Icon size={17} strokeWidth={2.2} aria-hidden />
      </span>
    )}
    <span className="min-w-0 flex-1">
      {/* the value and the chevron sit on the title's line only; the lines under it use the full width */}
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-[15px] leading-6 text-[#1c1c1e]">{title}</span>
        {value != null && <span className="shrink-0 text-[14px] text-[#8e8e93]">{value}</span>}
        {onClick && <ChevronLeft size={18} className="-me-1 shrink-0 text-[#c4c4c7]" aria-hidden />}
      </span>
      {detail && <span className="mt-0.5 block text-[12.5px] leading-5 text-[#8e8e93]">{detail}</span>}
      {children}
    </span>
  </Tag>
  );
};

const ProGroup = ({ title, children }: { title?: string; children: React.ReactNode }) => (
  <div>
    {title && <h3 className="px-4 pb-2 text-[13px] font-semibold text-[#8e8e93]">{title}</h3>}
    <div className="overflow-hidden rounded-[16px] bg-white">{children}</div>
  </div>
);

/**
 * The SMS credit, as part of the appointment SMS feature (its allowance), under that feature's description: what is
 * left of the gift credit and a gauge of it. Until a spent figure is reported the whole credit is shown as left.
 */
const SmsCreditLine = ({ used }: { used?: number | null }) => {
  const spent = typeof used === 'number' ? Math.min(SMS_GIFT_CREDIT_TOMAN, Math.max(0, used)) : 0;
  const left = SMS_GIFT_CREDIT_TOMAN - spent;
  return (
    <span className="mt-2 block">
      <span className="block text-[12.5px] leading-5 text-[#8e8e93]">
        <span className="font-bold text-[#1c1c1e]">{`${digits.format(left)} تومان`}</span>
        {` از ${digits.format(SMS_GIFT_CREDIT_TOMAN)} تومان اعتبار`}
      </span>
      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-black/[0.07]" aria-hidden>
        <span className="block h-full rounded-full bg-[#c9952a]" style={{ width: `${Math.round((left / SMS_GIFT_CREDIT_TOMAN) * 100)}%` }} />
      </span>
    </span>
  );
};

/** A thin upright line between two facts; any dot (· or •) reads as the Persian zero next to digits. */
const Divider = () => <span aria-hidden className="mx-2.5 inline-block h-3.5 w-px bg-current align-middle opacity-30" />;

/** «۳ پیامک روشن» / «خاموش»; nothing while unknown. */
export const smsStatusLabel = (on?: number | null) =>
  on == null ? undefined : on > 0 ? `${digits.format(on)} پیامک روشن` : 'خاموش';

/**
 * The page itself, for a given subscription — no network here, so it can be shown and tested on its own.
 * Apple's subscription page: the mark, one line that says until when and how many days are left, then a plain list of
 * what Pro gives with its value, and payment details only for a paid plan. One accent colour, no progress bar.
 */
export const PlusSubscriptionView = ({
  data,
  celebrate = 0,
  smsOn,
  onOpenSms,
  onAsk,
}: {
  data: MyPlusSubscription;
  now?: number;
  /** changes right after Pro was turned on here, to play the burst on the logo */
  celebrate?: number;
  /** how many automatic appointment SMS are on; null/undefined while unknown */
  smsOn?: number | null;
  /** opens the appointment SMS settings */
  onOpenSms?: () => void;
  /** opens a chat with the Pro product owner in the Paziresh24 messenger */
  onAsk?: () => void;
}) => {
  const sub = data.subscription;
  if (!sub) return null;
  const days = sub.remaining_days > 0 ? sub.remaining_days : 1;

  return (
    <div className="flex flex-col gap-5 pb-4">
      <ProHero title="پرو فعال است" celebrate={celebrate}>
        <p className="relative mt-1.5 text-[15px] leading-6 text-[#6e6e73]">
          {`تا ${planDay(sub.ends, true)}`}
          <Divider />
          {`${digits.format(days)} روز مانده`}
        </p>
      </ProHero>

      {data.features.length > 0 && (
        <ProGroup title="امکانات پرو">
          {data.features.map(feature =>
            isSmsFeature(feature.title) ? (
              <ProRow
                key={feature.title}
                icon={featureIcon(feature.title)}
                title={feature.title}
                detail={feature.description}
                value={smsStatusLabel(smsOn)}
                onClick={onOpenSms}
              >
                <SmsCreditLine used={data.sms_used_toman} />
              </ProRow>
            ) : (
              <ProRow key={feature.title} icon={featureIcon(feature.title)} title={feature.title} detail={feature.description} />
            ),
          )}
        </ProGroup>
      )}

      {!sub.free && (
        <ProGroup title="پرداخت">
          <ProRow title="نوع اشتراک" value={planKind(sub)} />
          {sub.paid_amount != null && <ProRow title="مبلغ پرداخت‌شده" value={`${digits.format(sub.paid_amount)} تومان`} />}
          <ProRow title="تمدید خودکار" value={sub.auto_renew ? 'روشن' : 'خاموش'} />
          <ProRow title="شروع" value={planDay(sub.started)} />
        </ProGroup>
      )}

      {onAsk && (
        <ProGroup>
          <ProRow icon={MessageCircleQuestion} title="سؤالی دربارهٔ پرو دارید؟" onClick={onAsk} />
        </ProGroup>
      )}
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
    <Pro24Mark height={10} tone="light" />
    پرو
  </span>
);

/**
 * Shown when Pro is switched on during the gift period, in the manner of Apple's welcome sheets: the gold «24» large
 * on a quiet page, a short title, and the two gifts as two plain rows that come in one after the other. Its button
 * really activates; afterwards the same sheet confirms in place.
 */
export const ProGiftInvoice = ({
  until,
  done,
  busy,
  onActivate,
  onDone,
}: {
  until: number;
  done: boolean;
  busy: boolean;
  onActivate: () => void;
  onDone: () => void;
}) => {
  const gifts = [
    {
      key: 'pro',
      // the same weight as the message icon: both sit in a soft tinted circle
      icon: (
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#fff3d6]">
          <span className="block w-[30px]">
            <Pro24Mark fill />
          </span>
        </span>
      ),
      title: 'اشتراک پرو',
      // the end date is already in the subtitle; this line says Pro keeps growing
      text: 'به‌زودی با ده‌ها امکان حرفه‌ای تازه',
    },
    {
      key: 'sms',
      icon: (
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#e3f8e9]">
          <MessageSquareText size={22} strokeWidth={2} className="text-[#1fa64a]" aria-hidden />
        </span>
      ),
      title: `${digits.format(SMS_GIFT_CREDIT_TOMAN / 1000)} هزار تومان اعتبار پیامک`,
      text: 'برای پیامک‌های خودکار نوبت',
    },
  ];
  // the celebration comes next: fetch it while the doctor reads the gifts
  useEffect(() => {
    preloadPartyPopper().catch(() => undefined);
  }, []);
  const style = (
    <style>{`
      @keyframes pro-in { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
      .pro-in { animation: pro-in .5s cubic-bezier(.2,.8,.2,1) both }
      @media (prefers-reduced-motion: reduce) { .pro-in { animation: none !important } }
    `}</style>
  );

  // After activation, Telegram's after-purchase screen: a big party popper, confetti over everything, two plain lines.
  if (done)
    return (
      <div className="flex flex-col items-center px-7 pb-5 pt-4 text-center">
        {style}
        {/* the popper bursts about .75s in; the screen fills with confetti at that moment */}
        <ConfettiRain delay={700} />
        <PartyPopperAnimation size={200} />
        <h2 className="pro-in mt-1 text-[27px] font-bold leading-[38px] tracking-tight text-[#1c1c1e]">پرو برای شما فعال شد</h2>
        <p className="pro-in mt-2 text-[15px] leading-7 text-[#6e6e73]" style={{ animationDelay: '.1s' }}>
          اشتراک شما تا {planDay(until, true)} فعال است
        </p>
        <div className="mt-8 w-full">
          <Button block size="lg" onClick={onDone}>
            متوجه شدم
          </Button>
        </div>
      </div>
    );

  return (
    <div className="flex flex-col px-7 pb-5 pt-9">
      {style}

      {/* the gift box opening with our «24» coming out; the canvas top is empty air (for balloons), so it tucks under the sheet edge */}
      <div className="relative mx-auto -mb-1 -mt-[78px]">
        <GiftBoxAnimation size={190} />
      </div>

      <h2 className="pro-in mt-2 whitespace-nowrap text-center text-[clamp(19px,6vw,27px)] font-bold leading-[38px] tracking-tight text-[#1c1c1e]">
        پرو را رایگان امتحان کنید
      </h2>
      <p
        className="pro-in mx-auto mt-2 max-w-[300px] text-center text-[15px] leading-6 text-[#6e6e73] [text-wrap:balance]"
        style={{ animationDelay: '.06s' }}
      >
        {`تا ${planDay(until, true).replace(/\s*\S+$/, '')} همهٔ امکانات پرو در اختیار شماست`}
      </p>

      <ul className="mt-8 flex flex-col gap-5">
        {gifts.map((gift, i) => (
          <li key={gift.key} className="pro-in flex items-center gap-4" style={{ animationDelay: `${0.25 + i * 0.15}s` }}>
            {gift.icon}
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-bold leading-6 text-[#1c1c1e]">{gift.title}</span>
              <span className="mt-0.5 block text-[14px] leading-[22px] text-[#6e6e73]">{gift.text}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-9 w-full">
        <Button block size="lg" loading={busy} onClick={onActivate}>
          دریافت هدیه
        </Button>
      </div>
    </div>
  );
};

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
  pager,
  stageProps,
  perks,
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
  /** Page dots for a preview that changes by itself (shown under the stage). */
  pager?: React.ReactNode;
  /** Touch handlers for swiping the preview. */
  stageProps?: React.HTMLAttributes<HTMLDivElement>;
  /** What exactly comes with it, one short row each (Apple's feature sheet). */
  perks?: Array<{ icon: LucideIcon; text: string }>;
}) => {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  // feature → (a short wait, this sheet goes down) → the gift sheet comes up → done
  const [phase, setPhase] = useState<'feature' | 'switching' | 'gift' | 'done'>('feature');
  const [preparing, setPreparing] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    if (!open) {
      timers.current.forEach(t => window.clearTimeout(t));
      timers.current = [];
      setPhase('feature');
      setPreparing(false);
    }
  }, [open]);
  useEffect(() => () => timers.current.forEach(t => window.clearTimeout(t)), []);
  // the gift box usually comes next: fetch it while the doctor reads this sheet
  useEffect(() => {
    if (open && promoUntil) preloadGiftBox().catch(() => undefined);
  }, [open, promoUntil]);
  const toGift = () => {
    preloadGiftBox().catch(() => undefined);
    setPreparing(true);
    timers.current.push(
      window.setTimeout(() => {
        setPreparing(false);
        setPhase('switching');
        timers.current.push(window.setTimeout(() => setPhase('gift'), 380));
      }, 800),
    );
  };
  const finish = () => {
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
        // During the gift period the gift sheet turns into the welcome; after it, the SDK's own checkout did that.
        if (promoUntil) setPhase('done');
        else finish();
      }
    } catch {
      /* nothing changed; the button can be tapped again */
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {promoUntil ? (
        <DsDrawer
          open={open && (phase === 'gift' || phase === 'done')}
          onOpenChange={next => {
            if (next) return;
            if (phase === 'done') finish();
            else onOpenChange(false);
          }}
          title="هدیهٔ اشتراک پرو"
          className="!p-0"
        >
          <div className="pb-[env(safe-area-inset-bottom)]">
            <ProGiftInvoice until={promoUntil} done={phase === 'done'} busy={busy} onActivate={activate} onDone={finish} />
          </div>
        </DsDrawer>
      ) : null}
      <DsDrawer
        open={open && phase === 'feature'}
        onOpenChange={next => {
          if (!next && phase === 'feature') onOpenChange(false);
        }}
        title={title}
        description={description}
        className="!p-0"
      >
        {
          <div className="flex flex-col pb-[env(safe-area-inset-bottom)]">
            <style>{`@keyframes pro-twinkle { 0%,100% { opacity: .4; transform: scale(.7) } 50% { opacity: 1; transform: scale(1) } } @media (prefers-reduced-motion: reduce) { .pro-anim { animation: none !important } }`}</style>
            {/* The stage: a warm glow rising from the bottom (white at the top, so it meets the sheet's handle with no seam)
            and the feature shown on a phone that comes up from below, as Telegram Premium does. */}
            <div
              {...stageProps}
              className="relative h-[206px] overflow-hidden bg-[radial-gradient(52%_66%_at_50%_44%,#f5d68c_0%,#fae6b6_38%,#fdf5e4_62%,#ffffff_84%)]"
            >
              <SparkField count={10} clear={64} />
              <div className="absolute bottom-[-44px] left-1/2 w-[236px] -translate-x-1/2 rounded-[34px] bg-[#1c1c1e] p-[7px] shadow-[0_18px_40px_-10px_rgba(120,80,10,0.55)]">
                <div className="h-[208px] overflow-hidden rounded-[27px] bg-white">
                  <div className="flex flex-col items-center gap-0.5 border-b border-black/[0.06] bg-[#f7f7f9] pb-1.5 pt-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#f0cd7a] to-[#c9952a] text-white">
                      <Icon size={13} strokeWidth={2.4} aria-hidden />
                    </span>
                    <span className="text-[10.5px] font-semibold text-[#1c1c1e]">پذیرش۲۴</span>
                  </div>
                  <div className="px-2.5 py-2.5">{preview}</div>
                </div>
              </div>
              {/* The phone sinks into the sheet instead of ending at a hard line. */}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-[linear-gradient(to_top,#fff_0%,rgba(255,255,255,0.75)_30%,rgba(255,255,255,0.3)_65%,rgba(255,255,255,0)_100%)]"
              />
            </div>

            <div className="px-6 pb-6 pt-5 text-center">
              {pager && <div className="-mt-1 mb-3">{pager}</div>}
              <ProBadge />
              <h2 className="mt-2 text-[22px] font-black leading-8 text-[#1c1c1e]">{title}</h2>
              <p className="mx-auto mt-1 max-w-[300px] text-[14.5px] leading-6 text-[#6e6e73]">{description}</p>
              {perks && perks.length > 0 && (
                <ul className="mx-auto mt-4 flex w-fit max-w-[320px] flex-col gap-2.5 text-start">
                  {perks.map(({ icon: PerkIcon, text }) => (
                    <li key={text} className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[#fff4d9] text-[#b8861e]">
                        <PerkIcon size={17} strokeWidth={2.2} aria-hidden />
                      </span>
                      <span className="text-[14.5px] leading-6 text-[#1c1c1e]">{text}</span>
                    </li>
                  ))}
                </ul>
              )}

              {gift && (
                <p className="mx-auto mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#fff4d9] px-3.5 py-1.5 text-[13.5px] font-bold text-[#8a6416]">
                  <Gift size={16} strokeWidth={2.3} aria-hidden />
                  {gift}
                </p>
              )}

              <div className="mx-auto mt-5 max-w-[340px]">
                <Button block size="lg" loading={busy || preparing} onClick={promoUntil ? toGift : activate}>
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
        }
      </DsDrawer>
    </>
  );
};

/** Profile settings → «اشتراک پرو». */
/** Paziresh24 user id of Pro's product owner (Amirhossein Beigi); doctors' questions about Pro go to his chat. */
export const PRO_SUPPORT_USER_ID = 3313319;

/**
 * Opens a chat with Pro's owner in the messenger: the chat of the last 72 hours if there is one (as the messenger
 * itself does), otherwise a new one.
 */
const useAskAboutPro = () => {
  const router = useRouter();
  const busy = useRef(false);
  return async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      // the messenger's modules touch `window` when they load, so they are loaded only here, on tap
      const [{ createQuickChatTicket, fetchQuickChatTickets }, { findRecentChatWithin72Hours }] = await Promise.all([
        import('@/modules/hami/app/api/quickChatTickets'),
        import('@/modules/hami/app/utils/quickChatRecent'),
      ]);
      let ticketId: string | number | undefined;
      try {
        const recent = findRecentChatWithin72Hours(await fetchQuickChatTickets(PRO_SUPPORT_USER_ID)) as { id?: string | number } | null;
        ticketId = recent?.id;
      } catch {
        // the list is only a shortcut; a new chat is made below
      }
      if (ticketId == null) ticketId = (await createQuickChatTicket(PRO_SUPPORT_USER_ID)).ticket_id;
      await router.push(`/_/chats/${ticketId}/`);
    } catch {
      toast.error('گفتگو باز نشد. دوباره بزنید.');
    } finally {
      busy.current = false;
    }
  };
};

export const PlusSubscriptionPanel = ({ onOpen }: { onClose: () => void; onOpen?: (screen: 'notifications') => void }) => {
  const queryClient = useQueryClient();
  const askAboutPro = useAskAboutPro();
  const userId = useUserInfoStore(state => state.info?.id);
  // the same list the SMS settings screen reads, so the count here matches what is switched on there
  const smsRules = useQuery(smsRulesQueryKey(userId), () => getSmsRules(userId as string | number), {
    enabled: !!userId,
    staleTime: 30_000,
    retry: false,
  });
  const query = useQuery(['plus-subscription-page'], fetchMyPlusSubscription, { retry: false, staleTime: 0 });
  const [busy, setBusy] = useState(false);
  // The gift invoice: open while choosing, `done` once Pro is really on.
  const [invoice, setInvoice] = useState<{ until: number; done: boolean } | null>(null);
  // a short wait on the button before the gift sheet comes up, so it reads as being prepared
  const [preparing, setPreparing] = useState(false);
  const openGift = (until: number) => {
    preloadGiftBox().catch(() => undefined);
    setPreparing(true);
    window.setTimeout(() => {
      setPreparing(false);
      setInvoice({ until, done: false });
    }, 800);
  };

  const activate = async () => {
    setBusy(true);
    try {
      // The gift subscription during the gift period, the SDK's checkout after it.
      if (await activatePlus()) {
        await Promise.all([
          queryClient.invalidateQueries(['plus-subscription']),
          queryClient.invalidateQueries(['plus-subscription-page']),
        ]);
        setInvoice(current => (current ? { ...current, done: true } : current));
      }
    } catch {
      /* the paywall already told the person what went wrong */
    } finally {
      setBusy(false);
    }
  };
  // once the sheet that turned Pro on goes down, the logo on the page behind it celebrates
  const [celebrate, setCelebrate] = useState(0);
  const closeInvoice = () => {
    if (invoice?.done) setCelebrate(n => n + 1);
    setInvoice(null);
  };
  const invoiceSheet = (
    <DsDrawer open={!!invoice} onOpenChange={next => !next && closeInvoice()} title="اشتراک پرو" className="!p-0">
      {invoice ? (
        <div className="pb-[env(safe-area-inset-bottom)]">
          <ProGiftInvoice until={invoice.until} done={invoice.done} busy={busy} onActivate={activate} onDone={closeInvoice} />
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
        <PlusSubscriptionView
          data={query.data}
          celebrate={celebrate}
          smsOn={smsRules.data ? smsRules.data.length : null}
          onOpenSms={onOpen ? () => onOpen('notifications') : undefined}
          onAsk={askAboutPro}
        />
        {invoiceSheet}
      </>
    );

  const promoUntil = query.data.promo_until;
  return (
    <>
      <PlusIntroView data={query.data} onActivate={promoUntil ? () => openGift(promoUntil) : activate} busy={busy || preparing} />
      {invoiceSheet}
    </>
  );
};

export default PlusSubscriptionPanel;
