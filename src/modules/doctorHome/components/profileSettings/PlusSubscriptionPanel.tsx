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
import { ProCardBadge, ProLogo } from './ProLogo';
import { SPARK_PATH, SparkField } from './Sparkles';
import { ConfettiBurst } from './Celebrate';
import { TiltCard } from './TiltCard';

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
    <div className="pointer-events-none absolute inset-x-0 top-0 h-48">
      <SparkField count={8} clear={34} />
    </div>
    <span
      className="pro-anim relative mx-auto block h-[104px] w-[104px] drop-shadow-[0_18px_28px_rgba(184,134,30,0.45)]"
      style={{ animation: 'pro-float 4s ease-in-out infinite' }}
    >
      <ProLogo className="h-full w-full" />
    </span>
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
    <svg viewBox="0 0 24 24" width={11} height={11} className="fill-white" aria-hidden>
      <path d={SPARK_PATH} />
    </svg>
    پرو
  </span>
);

/**
 * Shown when Pro is switched on during the gift period: a personal gift, not an invoice — a gold gift card (like
 * Apple's) carrying what is given, and a short note to the doctor by name saying why. Its button really activates;
 * afterwards the same sheet confirms in place.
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
  const fullName = useUserInfoStore(state => `${state?.info?.name ?? ''} ${state?.info?.family ?? ''}`.trim());
  return (
    <div className="flex flex-col items-center px-6 pb-6 pt-6">
      <style>{`@keyframes pro-welcome { 0% { transform: scale(1) } 40% { transform: scale(1.06) } 100% { transform: none } } @media (prefers-reduced-motion: reduce) { .pro-anim { animation: none !important } }`}</style>
      {/* The card itself: the gift, made out to this therapist by name */}
      <div className="relative w-full max-w-[280px]">
        {done && <ConfettiBurst />}
        <div className="pro-anim" style={{ animation: done ? 'pro-welcome .6s cubic-bezier(.2,.8,.3,1.2) both' : undefined }}>
          <TiltCard className="relative aspect-[1.586] w-full overflow-hidden rounded-[18px] bg-[linear-gradient(135deg,#b8893a_0%,#946520_32%,#7a4f14_68%,#5e3c0c_100%)] text-start text-[#fff6e0] shadow-[0_18px_36px_-14px_rgba(90,55,10,0.6)] ring-1 ring-inset ring-white/20 [text-shadow:0_1px_1px_rgba(40,25,0,0.35)]">
            {/* fine brushed-metal grain, the material of a premium card */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-60 bg-[repeating-linear-gradient(100deg,rgba(255,255,255,0.05)_0px,rgba(255,255,255,0.05)_1px,rgba(0,0,0,0)_1px,rgba(0,0,0,0)_3px)]"
            />
            <div className="relative z-[2] flex h-full flex-col justify-between p-5">
              <div className="flex items-start justify-between">
                <ProCardBadge />
                {done && (
                  <span
                    className="pro-anim inline-flex items-center gap-1 rounded-full border border-white/35 bg-white/15 px-2.5 py-1 text-[12.5px] font-bold text-[#fff6e0] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] backdrop-blur-md"
                    style={{ animation: 'pro-welcome .5s .5s both' }}
                  >
                    <Check size={13} strokeWidth={3.2} aria-hidden />
                    فعال
                  </span>
                )}
              </div>
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#fff6e0]/70">به نام</div>
                  <div className="truncate text-[17px] font-bold leading-7">{fullName || 'درمانگر گرامی'}</div>
                </div>
                <div className="shrink-0 text-end">
                  <div className="text-[11px] font-semibold text-[#fff6e0]/70">اعتبار تا</div>
                  <div className="text-[14px] font-bold leading-7">{planDay(until, true)}</div>
                </div>
              </div>
            </div>
          </TiltCard>
        </div>
      </div>

      {/* The note: a short thanks, then the second gift on its own row */}
      <div className="mt-6 w-full text-center">
        <p className="text-[18px] font-bold leading-8 text-[#1c1c1e]">{done ? 'اشتراک پرو شما فعال شد' : 'درمانگر گرامی'}</p>
        <p className="mx-auto mt-1 max-w-[340px] text-[15px] leading-7 text-[#3c3c43] [text-wrap:balance]">
          {done ? 'از امروز همهٔ امکانات پرو در اختیار شماست.' : 'سپاس که همراه پذیرش۲۴ هستید؛ اشتراک پرو هدیهٔ ما به شماست.'}
        </p>
        {!done && (
          <>
            {/* the second gift, quietly on its own line: an icon, the amount, and that it comes with the subscription */}
            <div className="mx-auto mt-4 flex w-fit items-center gap-2.5 rounded-full bg-[#fff6e0] py-1.5 pe-4 ps-1.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#f0cd7a] to-[#c9952a] text-white">
                <Gift size={15} strokeWidth={2.4} aria-hidden />
              </span>
              <span className="text-[14px] leading-6 text-[#5c4210]">
                <b className="font-bold">{`${digits.format(SMS_GIFT_CREDIT_TOMAN / 1000)} هزار تومان شارژ پیامک`}</b> همراه اشتراک
              </span>
            </div>
          </>
        )}
      </div>

      <div className="mt-6 w-full">
        {done ? (
          <Button block size="lg" onClick={onDone}>
            باشه
          </Button>
        ) : (
          <Button block size="lg" loading={busy} onClick={onActivate}>
            دریافت هدیه
          </Button>
        )}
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
  const toGift = () => {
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
export const PlusSubscriptionPanel = (_props: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const query = useQuery(['plus-subscription-page'], fetchMyPlusSubscription, { retry: false, staleTime: 0 });
  const [busy, setBusy] = useState(false);
  // The gift invoice: open while choosing, `done` once Pro is really on.
  const [invoice, setInvoice] = useState<{ until: number; done: boolean } | null>(null);
  // a short wait on the button before the gift sheet comes up, so it reads as being prepared
  const [preparing, setPreparing] = useState(false);
  const openGift = (until: number) => {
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
  const invoiceSheet = (
    <DsDrawer open={!!invoice} onOpenChange={next => !next && setInvoice(null)} title="اشتراک پرو" className="!p-0">
      {invoice ? (
        <div className="pb-[env(safe-area-inset-bottom)]">
          <ProGiftInvoice until={invoice.until} done={invoice.done} busy={busy} onActivate={activate} onDone={() => setInvoice(null)} />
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
