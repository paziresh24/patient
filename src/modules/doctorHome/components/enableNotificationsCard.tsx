import classNames from '@/common/utils/classNames';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useFeatureIsOn } from '@growthbook/growthbook-react';

import { DsButton, DsCard, ds } from '../designSystem';
import { useNativePushPrompt, type NativePushOutcome } from '../hooks/useNativePushPrompt';
import { sendDoctorHomeEvent } from '../utils/analytics';
import { DsDrawer } from './DsDrawer';
import { BellIcon } from './icons';

export const NATIVE_PUSH_FEATURE = 'doctor-home-native-push';

/** Doctor-specific copy; other places (patient after booking, …) write their own. */
const COPY = {
  bannerTitle: 'نوبت تازه و پیام بیمار را از دست ندهید',
  bannerCaption: 'همان لحظه روی گوشی خبردار شوید',
  bannerCta: 'روشن کردن',
  granted: {
    title: 'اعلان‌ها روشن شد',
    body: 'از این به بعد نوبت تازه، پیام بیمار و نظر جدید را همان لحظه روی گوشی می‌بینید.',
    cta: 'متوجه شدم',
  },
  denied: {
    title: 'اعلان‌ها خاموش ماند',
    body: 'بدون اعلان، نوبت تازه و پیام بیمار را فقط وقتی اپ را باز کنید می‌بینید.',
    cta: 'روشن کردن اعلان‌ها',
    later: 'بعداً',
  },
} as const;

/**
 * Doctor home: banner that turns on the Android app's native notifications, then a sheet with
 * the outcome. Shown only inside an app build that supports it, behind a GrowthBook flag.
 */
export const EnableNotificationsCard = ({ className }: { className?: string }) => {
  const isOn = useFeatureIsOn(NATIVE_PUSH_FEATURE);
  const userId = useUserInfoStore(state => state.info?.id);
  const { canAsk, outcome, enable, dismissOutcome } = useNativePushPrompt({
    onEvent: (name, data) => sendDoctorHomeEvent(userId, name as Parameters<typeof sendDoctorHomeEvent>[1], data),
  });

  if (!isOn) return null;

  return (
    <>
      {canAsk && (
        <DsCard padding="sm" onClick={enable} ariaLabel={COPY.bannerTitle} className={className}>
          <div className={classNames('flex items-center', ds.layout.listRowGap)}>
            <span className={classNames(ds.icon.containerCircle, 'h-10 w-10')}>
              <BellIcon className="h-5 w-5 origin-top animate-p24-bell-nudge motion-reduce:animate-none" />
            </span>
            <div className="min-w-0 flex-1">
              <p className={ds.type.cardTitle}>{COPY.bannerTitle}</p>
              <p className={classNames(ds.type.caption, 'mt-0.5')}>{COPY.bannerCaption}</p>
            </div>
            <span className={ds.type.pillButton}>{COPY.bannerCta}</span>
          </div>
        </DsCard>
      )}
      <NotificationsOutcomeSheet
        outcome={outcome}
        onClose={dismissOutcome}
        onRetry={() => {
          dismissOutcome();
          enable();
        }}
      />
    </>
  );
};

const NotificationsOutcomeSheet = ({
  outcome,
  onClose,
  onRetry,
}: {
  outcome: NativePushOutcome | null;
  onClose: () => void;
  onRetry: () => void;
}) => {
  const granted = outcome === 'granted';
  const copy = granted ? COPY.granted : COPY.denied;
  return (
    <DsDrawer
      open={outcome !== null}
      onOpenChange={open => {
        if (!open) onClose();
      }}
      title={copy.title}
    >
      {outcome && (
        <div className="flex flex-col items-center px-2 pb-2 pt-4 text-center">
          <BellAnimation granted={granted} />
          <p className="mt-6 text-lg font-bold text-slate-800">{copy.title}</p>
          <p className={classNames(ds.type.caption, 'mt-2 max-w-xs text-sm leading-6')}>{copy.body}</p>
          <div className="mt-6 flex w-full flex-col gap-2">
            {granted ? (
              <DsButton onClick={onClose} className="h-12 w-full">
                {COPY.granted.cta}
              </DsButton>
            ) : (
              <>
                <DsButton onClick={onRetry} className="h-12 w-full">
                  {COPY.denied.cta}
                </DsButton>
                <DsButton variant="text" onClick={onClose} className="h-12 w-full">
                  {COPY.denied.later}
                </DsButton>
              </>
            )}
          </div>
        </div>
      )}
    </DsDrawer>
  );
};

/** Ringing bell with waves that settles into a check (granted), or a muted bell (denied). */
const BellAnimation = ({ granted }: { granted: boolean }) => (
  <div className="relative flex h-28 w-28 items-center justify-center" aria-hidden>
    {granted &&
      [0, 1].map(i => (
        <span
          key={i}
          className="absolute inset-0 rounded-full bg-primary/15 animate-p24-bell-wave motion-reduce:hidden"
          style={{ animationDelay: `${i * 0.35}s` }}
        />
      ))}
    <span
      className={classNames(
        'relative flex h-20 w-20 items-center justify-center rounded-full',
        granted ? 'bg-primary/10 text-primary' : 'bg-slate-100 text-slate-400',
      )}
    >
      <BellIcon
        className={classNames(
          'h-10 w-10 origin-top motion-reduce:animate-none',
          granted ? 'animate-p24-bell-ring' : 'animate-p24-bell-muted',
        )}
      />
      {!granted && <span className="absolute h-0.5 w-12 rotate-45 rounded-full bg-slate-400" />}
    </span>
    {granted && (
      <span className="absolute bottom-3 left-3 flex h-8 w-8 scale-0 items-center justify-center rounded-full bg-emerald-500 text-white ring-4 ring-white animate-p24-check-pop motion-reduce:scale-100 motion-reduce:animate-none">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    )}
  </div>
);
