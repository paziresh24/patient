/**
 * Minimal pictures at the top of the two cards, so the channel is recognised rather than explained:
 * the app's notification banner dropping in, and a text the doctor receives (incoming, so on the left with its tail
 * at the bottom, like iOS Messages) popping in. Each has its own soft tint so the two cards read apart from the page.
 */
const FRAME = 'flex h-[84px] items-center overflow-hidden px-4';

// One-time entrance, skipped for users who ask for reduced motion.
const MOTION = `
@keyframes p24-banner-in { from { opacity: 0; transform: translateY(-120%) } to { opacity: 1; transform: none } }
@keyframes p24-bubble-in { 0% { opacity: 0; transform: scale(.6) } 70% { opacity: 1; transform: scale(1.04) } 100% { opacity: 1; transform: none } }
.p24-banner-in { animation: p24-banner-in .55s cubic-bezier(.2,.9,.3,1.15) .15s both }
.p24-bubble-in { animation: p24-bubble-in .45s cubic-bezier(.2,.8,.3,1) .35s both; transform-origin: bottom left }
@media (prefers-reduced-motion: reduce) { .p24-banner-in, .p24-bubble-in { animation: none } }
`;

const Motion = () => <style>{MOTION}</style>;

export const AppBannerPreview = () => (
  <div aria-hidden className={`${FRAME} bg-[linear-gradient(135deg,#dde7fb_0%,#e7e1f8_100%)]`}>
    <Motion />
    <div className="p24-banner-in flex w-full items-center gap-2.5 rounded-[14px] bg-white/90 px-3 py-2.5 shadow-[0_4px_14px_-6px_rgba(40,40,110,0.35)]">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#3d3f86] text-[12px] font-black text-white">
        24
      </span>
      <span className="min-w-0 flex-1 text-start">
        <span className="block text-[12.5px] font-bold leading-[17px] text-[#1c1c1e]">پذیرش۲۴</span>
        <span className="block truncate text-[13px] leading-[18px] text-[#3c3c43]">نوبت جدید: علی رضایی، فردا ۱۰:۳۰</span>
      </span>
    </div>
  </div>
);

export const SmsPreview = () => (
  <div aria-hidden className={`${FRAME} justify-end bg-[linear-gradient(135deg,#dcf5e4_0%,#e9f6dc_100%)]`}>
    <Motion />
    <span className="p24-bubble-in max-w-[82%] rounded-[18px] rounded-ee-[5px] bg-white px-3.5 py-2 text-[13px] leading-[19px] text-[#1c1c1e] shadow-[0_4px_14px_-6px_rgba(20,90,50,0.3)]">
      علی رضایی برای فردا ساعت ۱۰:۳۰ نوبت گرفت
    </span>
  </div>
);
