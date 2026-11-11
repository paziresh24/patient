/**
 * Two matched pictures that tell the channels apart without any explanatory text (Apple shows what an alert looks
 * like; Apple's Messages marks SMS in green): the app's banner on the lock screen, and a text in the SMS app. Same
 * height, full width at the top of their card.
 */
/** The app's icon drawn in its own colours (the PNG carries a white margin that shows at small sizes). */
const AppIcon = ({ size }: { size: number }) => (
  <span
    className="flex shrink-0 items-center justify-center rounded-[24%] bg-[#3d3f86] font-black text-white"
    style={{ width: size, height: size, fontSize: size * 0.4 }}
  >
    24
  </span>
);

const FRAME = "relative mb-1 h-[132px] overflow-hidden border-b border-black/[0.06]";

export const AppBannerPreview = () => (
  <div aria-hidden className={`${FRAME} bg-[linear-gradient(160deg,#9fb5f0_0%,#c7b5ec_50%,#efc3d6_100%)]`}>
    <div className="pt-3 text-center text-[30px] font-light leading-9 tracking-tight text-white/95">۹:۴۱</div>
    <div className="absolute inset-x-4 bottom-3.5 flex items-center gap-2.5 rounded-[16px] bg-white/75 px-3 py-2.5 shadow-[0_6px_18px_-8px_rgba(40,30,90,0.45)] backdrop-blur-md">
      <AppIcon size={34} />
      <span className="min-w-0 flex-1 text-start">
        <span className="flex items-center justify-between text-[12px]">
          <span className="font-bold text-[#1c1c1e]">پذیرش۲۴</span>
          <span className="text-[#6e6e73]">الان</span>
        </span>
        <span className="block truncate text-[13px] leading-5 text-[#1c1c1e]">نوبت جدید ثبت شد</span>
      </span>
    </div>
  </div>
);

export const SmsPreview = () => (
  <div aria-hidden className={`${FRAME} bg-[#fbfbfd]`}>
    <div className="flex flex-col items-center gap-1 border-b border-black/[0.06] bg-[#f7f7f9] pb-2 pt-3">
      <AppIcon size={30} />
      <span className="text-[11px] font-medium text-[#1c1c1e]">پذیرش۲۴</span>
    </div>
    <div className="flex px-4 pt-3">
      <span className="max-w-[80%] rounded-[18px] rounded-ss-[5px] bg-[#34c759] px-3.5 py-2 text-[13px] leading-5 text-white">
        نوبت شما با موفقیت ثبت شد
      </span>
    </div>
  </div>
);
