/**
 * Pictures at the top of the two cards, drawn the way iOS itself looks, so the channel is recognised rather than
 * explained: the lock screen with the app's notification (a second one stacked behind it, as iOS groups them), and
 * the Messages app with a «پیامک» label above an incoming grey bubble, exactly where iOS writes «Text Message».
 */
const FRAME = 'relative h-[156px] overflow-hidden border-b border-black/[0.06]';

const AppIcon = ({ size }: { size: number }) => (
  <span
    className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-[24%] bg-[linear-gradient(160deg,#4b4e9c_0%,#34367a_100%)] font-black leading-none text-white"
    style={{ width: size, height: size, fontSize: size * 0.4 }}
  >
    24
  </span>
);

export const AppBannerPreview = () => (
  <div aria-hidden className={`${FRAME} bg-[#8fa6ea]`}>
    {/* wallpaper: soft colour fields like the iOS default */}
    <span className="absolute -start-10 -top-16 h-48 w-48 rounded-full bg-[#b9a4f0] opacity-80 blur-2xl" />
    <span className="absolute -bottom-20 -end-6 h-52 w-52 rounded-full bg-[#f3b7cf] opacity-80 blur-2xl" />
    <span className="absolute bottom-0 start-1/3 h-32 w-32 rounded-full bg-[#9cc3f5] opacity-70 blur-2xl" />
    <div className="relative pt-3 text-center text-white">
      <div className="text-[11px] font-semibold opacity-90">سه‌شنبه ۲۰ آبان</div>
      <div className="text-[40px] font-semibold leading-[44px] tracking-tight">۹:۴۱</div>
    </div>
    {/* the stacked one behind */}
    <span className="absolute inset-x-8 top-[110px] h-12 rounded-[16px] bg-white/45 backdrop-blur" />
    <div className="absolute inset-x-4 top-[96px] flex items-center gap-2.5 rounded-[18px] bg-white/[0.72] px-3 py-2.5 shadow-[0_8px_24px_-12px_rgba(30,20,80,0.55)] backdrop-blur-xl">
      <AppIcon size={36} />
      <span className="min-w-0 flex-1 text-start">
        <span className="flex items-baseline justify-between text-[12.5px]">
          <span className="font-bold text-[#1c1c1e]">پذیرش۲۴</span>
          <span className="text-[11px] text-[#3c3c43]/60">الان</span>
        </span>
        <span className="block truncate text-[13px] leading-[18px] text-[#1c1c1e]">نوبت جدید: علی رضایی، فردا ۱۰:۳۰</span>
      </span>
    </div>
  </div>
);

export const SmsPreview = () => (
  <div aria-hidden className={`${FRAME} bg-white`}>
    <div className="flex flex-col items-center border-b border-black/[0.06] bg-[#f9f9f9]/95 pb-2 pt-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(180deg,#a5a9b4_0%,#878b96_100%)] text-[13px] font-bold text-white">
        پ
      </span>
      <span className="mt-1 text-[11px] text-[#1c1c1e]">
        پذیرش۲۴ <span className="text-[#c7c7cc]">‹</span>
      </span>
    </div>
    <div className="px-4 pt-2.5">
      <div className="text-center text-[10.5px] text-[#8e8e93]">
        <span className="font-semibold">پیامک</span> · امروز ۹:۴۱
      </div>
      <div className="mt-2 flex">
        <span className="max-w-[78%] rounded-[18px] rounded-ss-[5px] bg-[#e9e9eb] px-3.5 py-2 text-[13px] leading-[19px] text-[#1c1c1e]">
          نوبت شما برای فردا ۱۰:۳۰ ثبت شد
        </span>
      </div>
    </div>
  </div>
);
