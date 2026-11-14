import { DEFAULT_TOKENS, SMS_TOKENS, defaultSmsText } from '../../apis/appointmentNotifications';

/**
 * Minimal pictures at the top of the two cards, so the channel is recognised rather than explained:
 * the app's notification banner dropping in, and a text the doctor receives (incoming, so on the left with its tail
 * at the bottom, like iOS Messages) popping in. Same soft background as the event screen's message preview; white cards on it.
 */
const FRAME =
  'flex min-h-[92px] items-center py-3 overflow-hidden border-b border-black/[0.06] bg-[linear-gradient(160deg,#dfe9f3_0%,#eef1f6_55%,#f6efe4_100%)] px-4';

// One-time entrance, skipped for users who ask for reduced motion.
const MOTION = `
@keyframes p24-banner-in { from { opacity: 0; transform: translateY(-120%) } to { opacity: 1; transform: none } }
@keyframes p24-bubble-in { 0% { opacity: 0; transform: scale(.6) } 70% { opacity: 1; transform: scale(1.04) } 100% { opacity: 1; transform: none } }
.p24-banner-in { animation: p24-banner-in .55s cubic-bezier(.2,.9,.3,1.15) .15s both }
.p24-bubble-in { animation: p24-bubble-in .45s cubic-bezier(.2,.8,.3,1) .35s both; transform-origin: bottom left }
@media (prefers-reduced-motion: reduce) { .p24-banner-in, .p24-bubble-in { animation: none } }
`;

// The doctor's own new-appointment text, in the exact shape we send (default text + token lines).
const SAMPLE: Record<string, string> = { patientname: 'علی رضایی', booktime: 'فردا ساعت ۱۰:۳۰' };
// sample values, so it reads as a text that arrived, not a template
const DOCTOR_SAMPLE = [
  defaultSmsText('submit-book', 'doctor'),
  ...SMS_TOKENS.filter(t => DEFAULT_TOKENS.includes(t.id)).map(t => `${t.label}: ${SAMPLE[t.id] ?? t.sample}`),
].join('\n');

const Motion = () => <style>{MOTION}</style>;

export const AppBannerPreview = () => (
  <div aria-hidden className={FRAME}>
    <Motion />
    <div className="p24-banner-in relative w-full pb-[7px]">
      {/* iOS stacks a group: one card peeks out under the first */}
      <span className="absolute inset-x-4 bottom-0 h-6 rounded-[12px] bg-white/55" />
      <div className="relative w-full overflow-hidden rounded-[14px] bg-white">
        <div className="flex w-full items-center gap-2.5 px-3 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#3d3f86] text-[12px] font-black text-white">
            24
          </span>
          <span className="min-w-0 flex-1 text-start">
            <span className="block text-[12.5px] font-bold leading-[17px] text-[#1c1c1e]">پذیرش۲۴</span>
            <span className="block truncate text-[13px] leading-[18px] text-[#3c3c43]">نوبت جدید: علی رضایی، فردا ۱۰:۳۰</span>
          </span>
        </div>
        {/* the notification's own button, as the phone shows it (the real one has the single «مشاهده» action) */}
        <div className="flex border-t border-black/[0.06]">
          <span className="flex-1 py-2 text-center text-[13px] font-semibold leading-5 text-primary">مشاهده</span>
        </div>
      </div>
    </div>
  </div>
);

export const SmsPreview = () => (
  <div aria-hidden className={`${FRAME} justify-end`}>
    <Motion />
    <span className="p24-bubble-in max-w-[82%] rounded-[18px] rounded-ee-[5px] bg-white px-3.5 py-2 text-start text-[13px] leading-[21px] whitespace-pre-line text-[#1c1c1e]">
      {DOCTOR_SAMPLE}
    </span>
  </div>
);

/**
 * Top of the wallet-consent sheet: what they are switching on, before what it costs. A real appointment text pops in,
 * received, so on the left like the SMS card above the list (the same sample and background).
 */
export const SmsConsentPreview = ({ text }: { text?: string }) => (
  <div aria-hidden className={`${FRAME} min-h-[120px] w-full justify-end rounded-[20px] border-b-0`}>
    <Motion />
    <span className="p24-bubble-in max-w-[86%] rounded-[18px] rounded-ee-[5px] bg-white px-3.5 py-2 text-start text-[13px] leading-[21px] whitespace-pre-line text-[#1c1c1e] shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      {text || DOCTOR_SAMPLE}
    </span>
  </div>
);
