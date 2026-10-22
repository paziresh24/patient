import classNames from "@/common/utils/classNames";
import ProfileHeroPhoto from "./ProfileHeroPhoto";

export const GLASS_BASE =
  "inline-flex h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/30 bg-white/20 px-3 text-[0.85rem] font-semibold text-white no-underline shadow-[0_2px_12px_rgba(0,0,0,0.12)] backdrop-blur-[14px] transition-[background,transform] duration-200 hover:bg-white/30 hover:text-white active:scale-[0.96]";

// دایره‌ای بودن دکمه‌ی شیشه‌ای (قبلاً profile-hero__glass-btn--round)
export const GLASS_ROUND = "w-10 min-w-10 rounded-full p-0";

// کلاس قدیمی که UserProfileCard هنوز به‌عنوان modifier پاس می‌دهد
const LEGACY_ROUND = "profile-hero__glass-btn--round";

function glassClass(className) {
  const round = className.includes(LEGACY_ROUND);
  return classNames(GLASS_BASE, round && GLASS_ROUND, className);
}

export function ProfileHeroGlassButton({ className = "", children, ...props }) {
  return (
    <button type="button" className={glassClass(className)} {...props}>
      {children}
    </button>
  );
}

export function ProfileHeroGlassLink({ className = "", children, ...props }) {
  return (
    <a className={glassClass(className)} {...props}>
      {children}
    </a>
  );
}

const ACTION_BASE =
  "inline-flex min-h-[38px] max-w-[min(100%,220px)] cursor-pointer flex-row items-center justify-center gap-[7px] rounded-full border px-3.5 no-underline transition-[background,transform,filter] duration-200 disabled:cursor-not-allowed disabled:opacity-55";

const ACTION_VARIANTS = {
  glass:
    "border-slate-200 bg-slate-100 text-slate-900 hover:enabled:bg-slate-200 active:enabled:scale-[0.97]",
  primary:
    "border-transparent bg-primary text-white shadow-[0_2px_10px_rgba(56,97,251,0.3)] hover:enabled:brightness-[1.06] active:enabled:scale-[0.97]",
};

function actionClass(variant, className) {
  return classNames(ACTION_BASE, ACTION_VARIANTS[variant] || ACTION_VARIANTS.glass, className);
}

function ActionIcon({ icon, variant }) {
  if (!icon) return null;
  return (
    <span
      className={classNames(
        "inline-flex shrink-0 items-center justify-center",
        variant === "primary" ? "text-white" : "text-primary"
      )}
      aria-hidden
    >
      {icon}
    </span>
  );
}

function ActionLabel({ label, variant }) {
  return (
    <span
      className={classNames(
        "overflow-hidden text-ellipsis whitespace-nowrap text-xs leading-[1.2]",
        variant === "primary" ? "font-bold" : "font-semibold"
      )}
    >
      {label}
    </span>
  );
}

export function ProfileHeroAction({
  icon,
  label,
  onClick,
  disabled = false,
  title,
  variant = "glass",
  className = "",
  "aria-label": ariaLabel,
}) {
  return (
    <button
      type="button"
      className={actionClass(variant, className)}
      onClick={onClick}
      disabled={disabled}
      title={title || label}
      aria-label={ariaLabel || label}
    >
      <ActionIcon icon={icon} variant={variant} />
      {label ? <ActionLabel label={label} variant={variant} /> : null}
    </button>
  );
}

export function ProfileHeroActionLink({ href, icon, label, title, className = "", variant = "glass" }) {
  return (
    <a
      className={actionClass(variant, className)}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={title || label}
      aria-label={label}
    >
      <ActionIcon icon={icon} variant={variant} />
      <ActionLabel label={label} variant={variant} />
    </a>
  );
}

export default function ProfileHeroShell({
  remoteId,
  fullName,
  avatarUrl,
  avatarAlt = "",
  toolbarStart = null,
  toolbarEnd = null,
  name,
  subtitle = null,
  actions = null,
  tags = null,
  className = "",
}) {
  return (
    <section
      className={classNames("profile-hero relative z-[1] shrink-0", className)}
      aria-label="هدر پروفایل"
    >
      {/* .profile-hero__cover: ارتفاع cover در حالت modal را UserProfileCard.css با .user-profile-card--modal .profile-hero__cover override می‌کند */}
      <div
        className="profile-hero__cover h-[clamp(92px,16vw,124px)] bg-[linear-gradient(135deg,#3861fb_0%,#6f9dff_58%,#bfd8ff_100%)]"
        aria-hidden
      />

      {(toolbarStart || toolbarEnd) && (
        <div className="absolute inset-x-0 top-0 z-[3] flex items-center justify-between gap-2.5 px-3 pb-2.5 pt-[max(10px,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2">{toolbarStart}</div>
          <div className="flex items-center gap-2">{toolbarEnd}</div>
        </div>
      )}

      <div className="relative z-[2] -mt-[30px] rounded-t-[22px] bg-white px-4 pb-4 shadow-[0_-8px_22px_rgba(15,23,42,0.05)]">
        <div className="mx-auto flex max-w-[560px] flex-col items-center text-center">
          <div className="relative -mt-[42px] size-[84px] overflow-hidden rounded-full border-4 border-white bg-slate-200 shadow-[0_2px_10px_rgba(15,23,42,0.14)]">
            <ProfileHeroPhoto
              remoteId={remoteId}
              fullName={fullName}
              avatarUrl={avatarUrl}
              alt={avatarAlt}
            />
          </div>

          <div className="mt-3 min-w-0">
            {name ? (
              <h1 className="m-0 text-[clamp(1.2rem,4vw,1.4rem)] font-extrabold leading-[1.3] text-slate-900">
                {name}
              </h1>
            ) : null}
            {subtitle ? (
              <p className="mx-0 mb-0 mt-1 text-[0.85rem] leading-normal text-slate-500">{subtitle}</p>
            ) : null}
          </div>

          {actions ? (
            <div className="mt-3 flex w-full flex-wrap items-center justify-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {actions}
            </div>
          ) : null}
          {tags ? <div className="mt-2.5">{tags}</div> : null}
        </div>
      </div>
    </section>
  );
}
