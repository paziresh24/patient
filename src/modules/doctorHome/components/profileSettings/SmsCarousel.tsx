import { useEffect, useRef, useState } from 'react';
import { SMS_TOKENS, defaultSmsText, defaultTokens } from '../../apis/appointmentNotifications';

// Real-looking values for the preview, so it reads as a text that arrived, not a template.
const SAMPLE: Record<string, string> = { patientname: 'علی رضایی', booktime: 'فردا ساعت ۱۰:۳۰', refid: '۴۸۲۱۷۳' };
const sampleText = (event: string, receiver: string, doctorName: string) =>
  [
    defaultSmsText(event, receiver),
    ...SMS_TOKENS.filter(t => defaultTokens(receiver).includes(t.id)).map(
      t => `${t.label}: ${t.id === 'drname' ? doctorName || t.sample : SAMPLE[t.id] ?? t.sample}`,
    ),
  ]
    .filter(Boolean)
    .join('\n');

/** The appointment texts, each to a different receiver, so one preview shows the whole feature. */
export const SMS_SLIDES: Array<{ event: string; receiver: string; to: string }> = [
  { event: 'submit-book', receiver: 'patient', to: 'به بیمار' },
  { event: 'delete-book', receiver: 'assistant', to: 'به منشی' },
  { event: 'submit-book', receiver: 'doctor', to: 'به خودتان' },
  { event: 'remind-book', receiver: 'patient', to: 'به بیمار' },
];

const STEP_MS = 3200;

/**
 * Telegram's Premium preview: the messages change by themselves every few seconds, can be swiped, and dots show where
 * you are. Starts on the slide for the moment that was tapped; stops moving for users who ask for reduced motion.
 */
export const useSmsCarousel = (startEvent?: string) => {
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      SMS_SLIDES.findIndex(s => s.event === startEvent),
    ),
  );
  const touchX = useRef<number | null>(null);
  useEffect(() => {
    setIndex(
      Math.max(
        0,
        SMS_SLIDES.findIndex(s => s.event === startEvent),
      ),
    );
  }, [startEvent]);
  useEffect(() => {
    if (!startEvent) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    // restarts after every change, so a tap or swipe gets a full step before the next move
    const timer = setTimeout(() => setIndex(i => (i + 1) % SMS_SLIDES.length), STEP_MS);
    return () => clearTimeout(timer);
  }, [index, startEvent]);
  const go = (step: number) => setIndex(i => (i + step + SMS_SLIDES.length) % SMS_SLIDES.length);
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => (touchX.current = e.touches[0].clientX),
    onTouchEnd: (e: React.TouchEvent) => {
      if (touchX.current === null) return;
      const dx = e.changedTouches[0].clientX - touchX.current;
      touchX.current = null;
      if (Math.abs(dx) > 30) go(dx < 0 ? 1 : -1); // RTL: swiping left goes forward
    },
  };
  return { index, setIndex, swipe };
};

/** One text as it lands on the phone, with who receives it. */
export const SmsSlide = ({ index, doctorName }: { index: number; doctorName: string }) => {
  const slide = SMS_SLIDES[index];
  return (
    <div key={index} className="sms-in flex flex-col items-end gap-1 text-start" style={{ animation: 'sms-in .35s ease-out both' }}>
      <style>{`@keyframes sms-in { from { opacity: 0; transform: translateY(8px) scale(.97) } to { opacity: 1; transform: none } } @media (prefers-reduced-motion: reduce) { .sms-in { animation: none !important } }`}</style>
      <span className="px-1 text-[10.5px] font-semibold text-[#6e6e73]">{slide.to}</span>
      <span className="w-fit max-w-[92%] whitespace-pre-line rounded-[16px] rounded-ee-[4px] bg-[#e9e9eb] px-2.5 py-1.5 text-[11.5px] leading-[19px] text-[#1c1c1e]">
        {sampleText(slide.event, slide.receiver, doctorName)}
      </span>
    </div>
  );
};

/** The page dots under the preview. */
export const SmsDots = ({ index, onSelect }: { index: number; onSelect: (i: number) => void }) => (
  <div className="flex justify-center gap-1.5" role="tablist" aria-label="نمونهٔ پیامک‌ها">
    {SMS_SLIDES.map((s, i) => (
      <button
        key={s.event + s.receiver}
        type="button"
        role="tab"
        aria-selected={i === index}
        aria-label={s.to}
        onClick={() => onSelect(i)}
        className={`h-1.5 rounded-full transition-all duration-300 ${i === index ? 'w-4 bg-[#c9952a]' : 'w-1.5 bg-black/15'}`}
      />
    ))}
  </div>
);
