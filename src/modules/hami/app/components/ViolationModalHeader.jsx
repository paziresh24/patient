import classNames from "@/common/utils/classNames";
import UserAvatar from "./UserAvatar";
import { getPazireshAvatarUrl } from "../utils/pazireshAvatarUrl";

const ICON_TONE = {
  primary: "border-primary/30 bg-primary/[0.12] text-primary",
  danger: "border-red-500/30 bg-red-500/[0.12] text-red-600",
};

/**
 * Compact sheet header — avatar when remoteId given, else tone icon.
 * With avatar: name as title, action label in subtitle.
 */
export default function ViolationModalHeader({
  tone = "danger",
  icon: Icon,
  title,
  subtitle,
  onClose,
  remoteId,
  fullName = "",
}) {
  const name = String(fullName || "").trim();
  const hasAvatar = remoteId != null && remoteId !== "";
  const heading = hasAvatar && name ? name : title;
  const sub =
    hasAvatar && name
      ? [title, subtitle].filter(Boolean).join(" · ")
      : subtitle || "";

  return (
    <header className="mb-3 flex shrink-0 items-center justify-between gap-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {hasAvatar ? (
          <UserAvatar
            remoteId={remoteId}
            fullName={name || title || ""}
            avatarUrl={getPazireshAvatarUrl(remoteId)}
            className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full [&.user-avatar-root]:text-[0.95rem]"
            alt={name || title || "آواتار کاربر"}
          />
        ) : Icon ? (
          <div
            className={classNames(
              "grid h-10 w-10 shrink-0 place-items-center rounded-full border",
              ICON_TONE[tone] ?? ICON_TONE.danger
            )}
          >
            <Icon size={18} />
          </div>
        ) : null}
        <div className="min-w-0">
          <h2 className="m-0 truncate text-[0.98rem] font-extrabold tracking-tight text-slate-900">{heading}</h2>
          {sub ? <p className="m-0 mt-0.5 text-xs leading-[1.4] text-slate-500">{sub}</p> : null}
        </div>
      </div>
      {onClose ? (
        <button
          type="button"
          className="h-[34px] w-[34px] shrink-0 cursor-pointer rounded-[10px] border-0 bg-slate-900/5 text-xl leading-none text-slate-500"
          onClick={onClose}
          aria-label="بستن"
        >
          ×
        </button>
      ) : null}
    </header>
  );
}
