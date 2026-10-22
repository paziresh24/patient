/**
 * Shared presentational shell for the messenger's settings pages. Built on the site's own
 * Telegram-style settings primitives (common/components/settings/settingsList) so these screens look
 * the same as the profile settings of the rest of the site. Presentation only: no behaviour here.
 */
import { forwardRef, useState } from "react";
import AppBar from "@/common/components/layouts/appBar";
import classNames from "@/common/utils/classNames";
import Switch from "@/common/components/atom/switch";
import {
  SETTINGS_PAGE_BG,
  SettingsSection,
  SettingsRow,
  SettingsButton,
} from "@/common/components/settings/settingsList";

export { SETTINGS_PAGE_BG, SettingsSection, SettingsRow, SettingsButton };

/** Round spinner (replaces Mantine Loader and the old css dots). */
export const Spinner = ({ className, ...rest }) => (
  <span
    aria-hidden
    className={classNames("inline-block h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-primary border-t-transparent", className)}
    {...rest}
  />
);

/** Centered "loading" line used while a page fetches its settings. */
export const SettingsLoading = ({ children = "در حال بارگذاری..." }) => (
  <div className="flex flex-1 items-center justify-center gap-2 py-16 text-[13px] text-[#8a8a8a]" role="status">
    <Spinner />
    <span>{children}</span>
  </div>
);

/**
 * Full-height page: the site's real AppBar (same metrics as the profile sub-screens: page colour at rest, white once
 * content scrolls under it) and a centered scrolling column on the site's settings grey.
 * `className`/`contentClassName` allow hooks for existing selectors (root markers like .cl-settings).
 */
export function SettingsPage({
  title,
  onBack,
  topbarEnd,
  footer,
  children,
  className,
  contentClassName,
  as: Content = "div",
  ...rest
}) {
  const [scrolled, setScrolled] = useState(false);
  return (
    <div
      dir="rtl"
      className={classNames(
        "flex h-[var(--viewport-height,100dvh)] max-h-[var(--viewport-height,100dvh)] flex-col overflow-hidden text-[#222]",
        // `!`: the legacy shared rules for the page root classes (styles/settings-shell.css) also set a background
        "!bg-[#F2F2F2]",
        className
      )}
      {...rest}
    >
      <AppBar
        title={title || ""}
        backButton
        onBackClick={onBack}
        notification={false}
        largeTitle
        actionButton={topbarEnd}
        className={classNames(
          "shrink-0 !shadow-none transition-colors duration-150",
          scrolled ? "!bg-white shadow-[0_1px_0_rgba(0,0,0,0.06)]" : "!bg-[#F2F2F2]"
        )}
      />
      <Content
        onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 2)}
        className={classNames(
          "mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-[max(24px,env(safe-area-inset-bottom,0px))] pt-1 [&>*]:min-w-0 [&>*]:shrink-0",
          contentClassName
        )}
      >
        {children}
      </Content>
      {footer && (
        <div className="shrink-0 bg-[#F2F2F2] px-3 pb-[max(16px,env(safe-area-inset-bottom,0px))] pt-2">
          <div className="mx-auto w-full max-w-lg">{footer}</div>
        </div>
      )}
    </div>
  );
}

/** White rounded card with an accent title and optional muted description/footer (site SettingsSection). */
export function SettingsCard({ title, desc, footer, children, className, bodyClassName, ...rest }) {
  return (
    <SettingsSection title={title} footer={footer} className={className} {...rest}>
      {desc && <p className="px-[18px] pb-2 pt-1 text-[12.5px] leading-[20px] text-[#767c86]">{desc}</p>}
      <div className={classNames("flex flex-col gap-3 px-4 pb-3", bodyClassName)}>{children}</div>
    </SettingsSection>
  );
}

/** The site's coloured icon chip (same size/radius/gradient as SettingsRow's icon in the profile settings). */
export const RowChip = ({ icon: Icon, color = "bg-primary", className }) => (
  <span
    aria-hidden
    className={classNames(
      'relative flex h-[28px] w-[28px] shrink-0 items-center justify-center overflow-hidden rounded-[8px] text-white after:pointer-events-none after:absolute after:inset-0 after:bg-gradient-to-b after:from-white/20 after:to-black/[0.08] after:content-[""]',
      color,
      className
    )}
  >
    <Icon size={20} strokeWidth={2.1} className="relative z-[1]" aria-hidden />
  </span>
);

/** A title + description row with a site Switch at the end (optional coloured icon chip). */
export function SwitchRow({ title, desc, extra, checked, onChange, disabled, saving, label, className, icon, iconColor }) {
  return (
    <div className={classNames("flex items-center gap-3", disabled && "opacity-60", className)}>
      {icon && <RowChip icon={icon} color={iconColor} />}
      <div className="min-w-0 flex-1">
        <div className="text-[15px] leading-[23px] text-[#222]">{title}</div>
        {desc && <div className="mt-0.5 text-[12.5px] leading-[19px] text-[#767c86]">{desc}</div>}
        {extra}
      </div>
      {saving && <Spinner className="h-4 w-4" />}
      <Switch
        checked={!!checked}
        disabled={disabled}
        aria-label={label || (typeof title === "string" ? title : undefined)}
        onChange={(e) => onChange?.(e.target.checked)}
      />
    </div>
  );
}

const NOTE_TONES = {
  info: "bg-primary/5 text-slate-700",
  warn: "bg-amber-50 text-amber-800",
  error: "bg-red-50 text-red-600",
  success: "bg-emerald-50 text-emerald-700",
};

/** Inline notice (info / warn / error / success). */
export function Note({ tone = "info", className, children, ...rest }) {
  return (
    <div className={classNames("rounded-xl px-3.5 py-3 text-[13px] leading-[22px]", NOTE_TONES[tone], className)} {...rest}>
      {children}
    </div>
  );
}

const FIELD =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[15px] leading-7 text-[#222] outline-none transition-colors placeholder:text-[#a3a3a3] focus:border-primary disabled:opacity-50";

export const fieldClass = FIELD;

export const TextArea = forwardRef(function TextArea({ className, ...rest }, ref) {
  return <textarea ref={ref} rows={4} className={classNames(FIELD, "resize-y", className)} {...rest} />;
});

export const TextInput = forwardRef(function TextInput({ className, ...rest }, ref) {
  return <input ref={ref} className={classNames(FIELD, className)} {...rest} />;
});

export function Select({ className, children, ...rest }) {
  return (
    <select className={classNames(FIELD, className)} {...rest}>
      {children}
    </select>
  );
}

/** Primary / plain button, same look as the site's SettingsButton. */
export function ActionButton({ variant = "primary", className, children, loading, ...rest }) {
  return (
    <SettingsButton variant={variant} loading={loading} className={className} {...rest}>
      {children}
    </SettingsButton>
  );
}

/** Small text button (reset, link-like). */
export function TextButton({ className, children, ...rest }) {
  return (
    <button type="button" className={classNames("text-[13px] font-medium text-primary active:opacity-70 disabled:opacity-50", className)} {...rest}>
      {children}
    </button>
  );
}
