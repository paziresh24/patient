/**
 * The page header in the way of Apple's notification settings: two small phone drawings, side by side, made of
 * shapes rather than words — the app's banner on a lock screen, and a green text in the SMS app — each named under
 * it with the same word as the card below («اعلان‌ها» / «پیامک‌ها»).
 */
const Phone = ({ children, screen }: { children: React.ReactNode; screen: string }) => (
  <span className="relative block h-[148px] w-[90px] rounded-[20px] bg-[#1c1c1e] p-[3px] shadow-[0_10px_24px_-12px_rgba(0,0,0,0.45)]">
    <span className={`relative block h-full w-full overflow-hidden rounded-[17px] ${screen}`}>
      <span className="absolute left-1/2 top-[5px] h-[7px] w-[26px] -translate-x-1/2 rounded-full bg-[#1c1c1e]" />
      {children}
    </span>
  </span>
);

const Bar = ({ w, className = 'bg-black/15' }: { w: string; className?: string }) => (
  <span className={`block h-[4px] rounded-full ${className}`} style={{ width: w }} />
);

const AppIcon = ({ size }: { size: number }) => (
  <span
    className="flex shrink-0 items-center justify-center rounded-[26%] bg-[#3d3f86] font-black leading-none text-white"
    style={{ width: size, height: size, fontSize: size * 0.42 }}
  >
    24
  </span>
);

export const ChannelHero = () => (
  <div aria-hidden className="flex items-end justify-center gap-10 pb-1 pt-3">
    <span className="flex flex-col items-center gap-2">
      <Phone screen="bg-[linear-gradient(165deg,#9fb5f0_0%,#c7b5ec_55%,#efc3d6_100%)]">
        <span className="mt-[22px] block text-center text-[17px] font-light leading-5 text-white/95">۹:۴۱</span>
        <span className="absolute inset-x-[6px] top-[58px] flex items-center gap-[5px] rounded-[9px] bg-white/80 p-[5px] shadow-[0_3px_8px_-4px_rgba(40,30,90,0.5)]">
          <AppIcon size={16} />
          <span className="flex flex-1 flex-col gap-[3px]">
            <Bar w="70%" className="bg-black/30" />
            <Bar w="90%" />
          </span>
        </span>
      </Phone>
      <span className="text-[12px] font-medium text-[#6e6e73]">اعلان‌ها</span>
    </span>
    <span className="flex flex-col items-center gap-2">
      <Phone screen="bg-white">
        <span className="flex flex-col items-center gap-[3px] border-b border-black/[0.06] bg-[#f7f7f9] pb-[5px] pt-[16px]">
          <AppIcon size={16} />
          <Bar w="30%" className="bg-black/20" />
        </span>
        <span className="mt-[10px] flex flex-col items-start gap-[6px] px-[7px]">
          <span className="flex w-[78%] flex-col gap-[3px] rounded-[9px] rounded-ss-[3px] bg-[#34c759] px-[6px] py-[6px]">
            <Bar w="100%" className="bg-white/80" />
            <Bar w="65%" className="bg-white/80" />
          </span>
          <span className="flex w-[60%] flex-col gap-[3px] rounded-[9px] rounded-ss-[3px] bg-[#34c759] px-[6px] py-[6px]">
            <Bar w="85%" className="bg-white/80" />
          </span>
        </span>
      </Phone>
      <span className="text-[12px] font-medium text-[#6e6e73]">پیامک‌ها</span>
    </span>
  </div>
);
