import UserAvatar from "./UserAvatar";
import { getPazireshAvatarUrl } from "../utils/pazireshAvatarUrl";
import "../styles/app-sheet-modal.css";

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
    <header className="asm-header">
      <div className="asm-header__lead">
        {hasAvatar ? (
          <UserAvatar
            remoteId={remoteId}
            fullName={name || title || ""}
            avatarUrl={getPazireshAvatarUrl(remoteId)}
            className="asm-header__media"
            alt={name || title || "آواتار کاربر"}
          />
        ) : Icon ? (
          <div className={`asm-header__icon asm-header__icon--${tone}`}>
            <Icon size={18} />
          </div>
        ) : null}
        <div className="asm-header__text">
          <h2 className="asm-header__title">{heading}</h2>
          {sub ? <p className="asm-header__subtitle">{sub}</p> : null}
        </div>
      </div>
      {onClose ? (
        <button type="button" className="asm-header__close" onClick={onClose} aria-label="بستن">
          ×
        </button>
      ) : null}
    </header>
  );
}
