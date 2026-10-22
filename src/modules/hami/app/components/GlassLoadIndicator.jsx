import "./GlassLoadIndicator.css";

/** Textless liquid-glass loading pill — use aria-label for screen readers. */
export default function GlassLoadIndicator({
  className = "",
  size = "sm",
  block = false,
  label = "در حال بارگذاری",
}) {
  return (
    <div
      className={`glass-load-indicator glass-load-indicator--${size}${block ? " glass-load-indicator--block" : ""}${className ? ` ${className}` : ""}`}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <span className="glass-load-indicator__ring" aria-hidden="true" />
    </div>
  );
}
