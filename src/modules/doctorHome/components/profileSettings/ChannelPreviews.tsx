/**
 * Two tiny pictures that tell the channels apart without any explanatory text (Apple's notification settings show
 * what an alert looks like; Apple's Messages marks SMS in green): an app banner on the phone's screen, and a text
 * message in the phone's SMS app.
 */
export const AppBannerPreview = () => (
  <div aria-hidden className="mx-4 mt-3 overflow-hidden rounded-[14px] bg-[linear-gradient(135deg,#cfd9f7_0%,#e6dcf5_55%,#f6e2ea_100%)] px-3 pb-3 pt-2.5">
    <div className="mb-2 text-center text-[11px] font-semibold tracking-wide text-[#1c1c1e]/55">۹:۴۱</div>
    <div className="flex items-center gap-2.5 rounded-[14px] bg-white/80 px-2.5 py-2 shadow-[0_4px_14px_-6px_rgba(0,0,0,0.25)] backdrop-blur">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-primary text-[12px] font-black text-white">۲۴</span>
      <span className="min-w-0 flex-1 text-start">
        <span className="flex items-center justify-between text-[11.5px]">
          <span className="font-bold text-[#1c1c1e]">پذیرش۲۴</span>
          <span className="text-[#8e8e93]">الان</span>
        </span>
        <span className="block truncate text-[12.5px] leading-5 text-[#1c1c1e]">نوبت جدید ثبت شد</span>
      </span>
    </div>
  </div>
);

export const SmsPreview = () => (
  <div aria-hidden className="mx-4 mb-1 mt-2 overflow-hidden rounded-[14px] bg-[#f2f2f7] px-3 pb-3 pt-2.5">
    <div className="flex flex-col items-center gap-0.5 pb-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#b9bcc4] text-[10px] font-bold text-white">۲۴</span>
      <span className="text-[10.5px] text-[#6e6e73]">پذیرش۲۴</span>
    </div>
    <div className="flex justify-start">
      <span className="max-w-[80%] rounded-[16px] rounded-ss-[4px] bg-[#34c759] px-3 py-1.5 text-[12.5px] leading-5 text-white">نوبت شما با موفقیت ثبت شد</span>
    </div>
  </div>
);
