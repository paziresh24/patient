import classNames from '@/common/utils/classNames';
import { useUserInfoStore } from '@/modules/login/store/userInfo';
import { useEffect, useState, type CSSProperties } from 'react';

import { DsButton } from '../designSystem/DsButton';
import { ds } from '../designSystem/tokens';
import { useNativePushPrompt, type NativePushOutcome } from '../hooks/useNativePushPrompt';
import { sendDoctorHomeEvent } from '../utils/analytics';
import { DsDrawer } from './DsDrawer';

const COPY = {
  ask: {
    title: 'پیام‌های تازه را همان لحظه ببینید',
    body: 'اعلان را روشن کنید تا هر پیام تازه، حتی وقتی اپ بسته است، روی گوشی‌تان بیاید.',
    cta: 'روشن کردن اعلان',
    later: 'بعداً',
  },
  granted: {
    title: 'اعلان‌ها روشن شد',
    body: 'از این به بعد هر پیام تازه همان لحظه روی گوشی‌تان می‌آید.',
    cta: 'متوجه شدم',
  },
  denied: {
    title: 'اعلان‌ها خاموش ماند',
    body: 'بدون اعلان، پیام تازه را فقط وقتی اپ را باز کنید می‌بینید.',
    cta: 'روشن کردن اعلان',
    later: 'بعداً',
  },
} as const;

/** «بعداً» keeps the sheet away for this long; then it asks again on the next visit. */
export const ASK_AGAIN_MS = 7 * 24 * 60 * 60 * 1000;
const LATER_KEY = 'p24-chats-push-later';

export const laterIsActive = (now: number, laterAt: string | null) => {
  const at = Number(laterAt);
  return Number.isFinite(at) && at > 0 && now - at < ASK_AGAIN_MS;
};

const readLater = () => {
  try {
    return window.localStorage.getItem(LATER_KEY);
  } catch {
    return null;
  }
};
const writeLater = () => {
  try {
    window.localStorage.setItem(LATER_KEY, String(Date.now()));
  } catch {
    // private mode: the sheet simply asks again next time
  }
};

/**
 * Chats: in an app build that can turn on native notifications, while they are off, a sheet asks
 * once on entering the chat list; «بعداً» waits a week. The result sheet follows the app's answer.
 */
export const ChatsNotificationsSheet = ({ active }: { active: boolean }) => {
  const userId = useUserInfoStore(state => state.info?.id);
  const { canAsk, outcome, enable, dismissOutcome } = useNativePushPrompt({
    onEvent: (name, data) =>
      sendDoctorHomeEvent(userId, name as Parameters<typeof sendDoctorHomeEvent>[1], { ...data, place: 'chats' }),
  });
  const [askOpen, setAskOpen] = useState(false);
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    if (!active || !canAsk || asked || outcome) return;
    if (laterIsActive(Date.now(), readLater())) return;
    setAsked(true);
    setAskOpen(true);
  }, [active, canAsk, asked, outcome]);

  const later = () => {
    writeLater();
    setAskOpen(false);
  };
  const turnOn = () => {
    setAskOpen(false);
    enable();
  };

  return (
    <>
      <DsDrawer
        open={askOpen}
        onOpenChange={open => {
          if (!open) later();
        }}
        title={COPY.ask.title}
      >
        <div className="flex flex-col items-center px-6 pb-2 pt-6 text-center">
          <AskBell />
          <p className="mt-5 text-lg font-bold text-slate-800 [text-wrap:balance]">{COPY.ask.title}</p>
          <p className={classNames(ds.type.caption, 'mt-2 max-w-[18rem] text-sm leading-6 [text-wrap:balance]')}>{COPY.ask.body}</p>
          <div className="mt-8 flex w-full flex-col gap-1">
            <DsButton onClick={turnOn} className="h-12 w-full">
              {COPY.ask.cta}
            </DsButton>
            <DsButton variant="text" onClick={later} className="h-12 w-full">
              {COPY.ask.later}
            </DsButton>
          </div>
        </div>
      </DsDrawer>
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

/** The ask: the bell in the brand circle, nudging. */
const AskBell = () => (
  <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden>
    <SolidBell className="h-10 w-10 origin-top animate-p24-bell-nudge motion-reduce:animate-none" />
  </span>
);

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
        <div className="flex flex-col items-center px-6 pb-2 pt-6 text-center">
          <BellAnimation granted={granted} />
          <p className="mt-5 text-lg font-bold text-slate-800">{copy.title}</p>
          <p className={classNames(ds.type.caption, 'mt-2 max-w-[18rem] text-sm leading-6 [text-wrap:balance]')}>{copy.body}</p>
          <div className="mt-8 flex w-full flex-col gap-1">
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

/** Filled bell (the outline icon looked thin at this size). */
const SolidBell = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5v3.6l-1.7 2.9A1 1 0 0 0 4.7 17h14.6a1 1 0 0 0 .9-1.5l-1.7-2.9V9A6.5 6.5 0 0 0 12 2.5Z" />
    <path d="M9.2 18.5a2.9 2.9 0 0 0 5.6 0H9.2Z" />
  </svg>
);

const CONFETTI_COLORS = ['bg-primary', 'bg-emerald-500', 'bg-amber-400', 'bg-pink-500', 'bg-secondary'];
const CONFETTI = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const r = 64 + (i % 3) * 10;
  return { x: Math.round(Math.cos(angle) * r), y: Math.round(Math.sin(angle) * r), color: CONFETTI_COLORS[i % 5], round: i % 2 === 0 };
});

/** Granted: a grey bell lights up blue, rings and throws confetti. Denied: a muted, crossed-out bell. */
const BellAnimation = ({ granted }: { granted: boolean }) => (
  <div className="relative flex h-32 w-32 items-center justify-center" aria-hidden>
    {granted &&
      CONFETTI.map((c, i) => (
        <span
          key={i}
          className={classNames(
            'absolute h-2 w-2 animate-p24-confetti motion-reduce:hidden',
            c.color,
            c.round ? 'rounded-full' : 'rounded-[2px]',
          )}
          style={{ '--p24-x': `${c.x}px`, '--p24-y': `${c.y}px` } as CSSProperties}
        />
      ))}
    <span
      className={classNames(
        'relative flex h-20 w-20 items-center justify-center rounded-full',
        granted
          ? 'animate-p24-bell-light-up motion-reduce:animate-none motion-reduce:bg-primary motion-reduce:text-white'
          : 'bg-slate-100 text-slate-400',
      )}
    >
      <SolidBell
        className={classNames(
          'h-10 w-10 origin-top motion-reduce:animate-none',
          granted ? 'animate-p24-bell-ring' : 'animate-p24-bell-muted',
        )}
      />
      {!granted && <span className="absolute h-1 w-12 rotate-45 rounded-full bg-slate-400 ring-2 ring-slate-100" />}
    </span>
  </div>
);
