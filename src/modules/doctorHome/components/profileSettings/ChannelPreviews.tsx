/**
 * Minimal pictures at the top of the two cards, so the channel is recognised rather than explained: the app's
 * notification on a soft lock-screen tint, and an incoming text under iOS's own «پیامک» label. Same height, same
 * padding, nothing else.
 */
const FRAME = 'relative flex h-[104px] flex-col justify-center overflow-hidden border-b border-black/[0.06] px-4';

const AppIcon = ({ size }: { size: number }) => (
  <span
    className="flex shrink-0 items-center justify-center rounded-[24%] bg-[#3d3f86] font-black leading-none text-white"
    style={{ width: size, height: size, fontSize: size * 0.4 }}
  >
    24
  </span>
);

export const AppBannerPreview = () => (
  <div aria-hidden className={`${FRAME} bg-[linear-gradient(135deg,#c9d6f6_0%,#ddd3f3_55%,#f1d9e4_100%)]`}>
    <div className="relative">
      {/* iOS stacks a group: one card peeks out under the first */}
      <span className="absolute inset-x-4 -bottom-[7px] h-6 rounded-[14px] bg-white/45" />
      <div className="relative flex items-center gap-2.5 rounded-[16px] bg-white/85 px-3 py-2.5 shadow-[0_6px_18px_-10px_rgba(30,20,80,0.45)] backdrop-blur">
        <AppIcon size={34} />
        <span className="min-w-0 flex-1 text-start">
          <span className="flex items-baseline justify-between gap-2 text-[12.5px]">
            <span className="font-bold text-[#1c1c1e]">پذیرش۲۴</span>
            <span className="text-[11px] text-[#3c3c43]/60">الان</span>
          </span>
          <span className="block truncate text-[13px] leading-[18px] text-[#1c1c1e]">نوبت جدید: علی رضایی، فردا ۱۰:۳۰</span>
        </span>
      </div>
    </div>
  </div>
);

export const SmsPreview = () => (
  <div aria-hidden className={`${FRAME} bg-white`}>
    <div className="text-center text-[10.5px] text-[#8e8e93]">پیامک · امروز ۹:۴۱</div>
    <div className="mt-2 flex">
      <span className="max-w-[82%] rounded-[18px] rounded-ss-[5px] bg-[#e9e9eb] px-3.5 py-2 text-[13px] leading-[19px] text-[#1c1c1e]">
        پذیرش۲۴: نوبت شما برای فردا ۱۰:۳۰ ثبت شد
      </span>
    </div>
  </div>
);
