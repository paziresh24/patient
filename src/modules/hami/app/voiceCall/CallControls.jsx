/**
 * Icons and round buttons of the call screens, shared by the in-app call screen (VoiceCallOverlay) and the
 * lock-screen call page (LockCallPage), so both look the same. Kept light: no messenger code, only icons.
 */
import { GLASS } from "./CallScreenShell";
import cn from "@/common/utils/classNames";
import PhoneIcon from "@/common/components/icons/phone";
import ChevronIcon from "@/common/components/icons/chevron";
import MicIcon from "../icons/MicIcon";
import MicOffIcon from "../icons/MicOffIcon";
import VideoIcon from "../icons/VideoIcon";
import VideoOffIcon from "../icons/VideoOffIcon";
import CameraFlipIcon from "../icons/CameraFlipIcon";
import DotsIcon from "../icons/DotsIcon";
import VolumeIcon from "../icons/VolumeIcon";

export function Icon({ name }) {
  const cls = "h-[26px] w-[26px]";
  if (name === "phone") return <PhoneIcon className={cls} aria-hidden />;
  if (name === "hangup") return <PhoneIcon className={cls} style={{ transform: "rotate(135deg)" }} aria-hidden />;
  if (name === "minimize") return <ChevronIcon dir="bottom" className="h-5 w-5" aria-hidden />;
  if (name === "back")
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M19 12H5M11 18l-6-6 6-6" />
      </svg>
    );
  if (name === "more") return <DotsIcon />;
  if (name === "cam") return <VideoIcon className={cls} />;
  if (name === "cam-off") return <VideoOffIcon className={cls} />;
  if (name === "flip") return <CameraFlipIcon className={cls} />;
  if (name === "mic") return <MicIcon className={cls} />;
  if (name === "mic-off") return <MicOffIcon className={cls} />;
  return <VolumeIcon className={cls} />;
}

/**
 * `bare`: the in-call row, like a messenger's: icon-only circles (the label stays for screen readers and as a
 * tooltip). Otherwise a big labelled circle (incoming call: answer / decline).
 * @param {{ icon: string, label: string, onClick?: () => void, variant?: string, pressed?: boolean, bare?: boolean }} props
 */
export function RoundButton({ icon, label, onClick, variant = "", pressed, bare = false }) {
  return (
    <button
      type="button"
      className={cn(
        "group flex flex-none cursor-pointer touch-manipulation flex-col items-center gap-2 border-0 bg-transparent p-0 font-[inherit] text-[color:var(--cg-fg)]",
        bare ? "w-[76px]" : "w-[84px]"
      )}
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
    >
      <span
        className={cn(
          GLASS,
          "flex size-[72px] items-center justify-center rounded-full transition-[transform,background-color,color] duration-200 ease-out group-active:scale-90 [&_svg]:!size-[28px]",
          "group-aria-pressed:bg-[var(--cg-on-bg)] group-aria-pressed:text-[color:var(--cg-on-fg)] group-aria-pressed:shadow-[0_8px_24px_rgba(56,97,251,0.3)]",
          variant === "danger" && "!border-transparent !bg-[#ff3b30] !text-white shadow-[0_8px_28px_rgba(255,59,48,0.45),inset_0_1px_0_rgba(255,255,255,0.35)]",
          variant === "success" && "!border-transparent !bg-[#30d158] !text-white shadow-[0_8px_28px_rgba(48,209,88,0.45),inset_0_1px_0_rgba(255,255,255,0.35)]"
        )}
      >
        <Icon name={icon} />
      </span>
      <span className="max-w-full truncate text-[12px] font-medium leading-4 text-[color:var(--cg-sub)]">{label}</span>
    </button>
  );
}
