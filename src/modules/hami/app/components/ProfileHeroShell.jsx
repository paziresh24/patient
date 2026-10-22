import ProfileHeroPhoto from "./ProfileHeroPhoto";

export function ProfileHeroGlassButton({ className = "", children, ...props }) {
  return (
    <button
      type="button"
      className={`profile-hero__glass-btn ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export function ProfileHeroGlassLink({ className = "", children, ...props }) {
  return (
    <a className={`profile-hero__glass-btn ${className}`.trim()} {...props}>
      {children}
    </a>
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
      className={`profile-hero__action profile-hero__action--${variant} ${className}`.trim()}
      onClick={onClick}
      disabled={disabled}
      title={title || label}
      aria-label={ariaLabel || label}
    >
      {icon ? (
        <span className="profile-hero__action-icon" aria-hidden>
          {icon}
        </span>
      ) : null}
      {label ? <span className="profile-hero__action-label">{label}</span> : null}
    </button>
  );
}

export function ProfileHeroActionLink({ href, icon, label, title, className = "", variant = "glass" }) {
  return (
    <a
      className={`profile-hero__action profile-hero__action--${variant} ${className}`.trim()}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={title || label}
      aria-label={label}
    >
      {icon ? (
        <span className="profile-hero__action-icon" aria-hidden>
          {icon}
        </span>
      ) : null}
      <span className="profile-hero__action-label">{label}</span>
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
    <section className={`profile-hero ${className}`.trim()} aria-label="هدر پروفایل">
      <div className="profile-hero__cover" aria-hidden />

      {(toolbarStart || toolbarEnd) && (
        <div className="profile-hero__toolbar">
          <div className="profile-hero__toolbar-start">{toolbarStart}</div>
          <div className="profile-hero__toolbar-end">{toolbarEnd}</div>
        </div>
      )}

      <div className="profile-hero__panel">
        <div className="profile-hero__content">
          <div className="profile-hero__avatar">
            <ProfileHeroPhoto
              remoteId={remoteId}
              fullName={fullName}
              avatarUrl={avatarUrl}
              alt={avatarAlt}
            />
          </div>

          <div className="profile-hero__meta">
            {name ? <h1 className="profile-hero__name">{name}</h1> : null}
            {subtitle ? <p className="profile-hero__subtitle">{subtitle}</p> : null}
          </div>

          {actions ? <div className="profile-hero__actions">{actions}</div> : null}
          {tags ? <div className="profile-hero__tags-wrap">{tags}</div> : null}
        </div>
      </div>
    </section>
  );
}
