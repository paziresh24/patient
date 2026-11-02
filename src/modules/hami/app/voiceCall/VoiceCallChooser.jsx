/**
 * انتخاب نوع تماس: تماس اینترنتی، تماس تصویری (هر دو داخل پذیرش۲۴) یا تماس امن (تلفنی).
 * تماس امن فقط وقتی هست که برای این گفت‌وگو فعال باشد.
 */

import { useEffect } from "react";
import { ShieldCheck, Video, Wifi } from "lucide-react";
import Modal from "@/common/components/atom/modal";
import { SETTINGS_PAGE_BG, SettingsButton, SettingsRow, SettingsSection } from "@/common/components/settings/settingsList";

/** A way of calling; one that isn't available now stays visible, greyed, with its reason under the list. */
function Option({ title, subtitle, suggested, disabled, onClick, icon, iconColor }) {
  return (
    <div className={disabled ? "opacity-55" : undefined}>
      <SettingsRow
        icon={icon}
        iconColor={iconColor}
        title={title}
        subtitle={subtitle}
        value={suggested ? "پیشنهادی" : undefined}
        onClick={disabled ? undefined : onClick}
      />
    </div>
  );
}

/**
 * @param {{ inApp: null | { allowed: boolean, reasonText: string }, onInApp: (kind: "voice" | "video") => void, safe: null | { allowed: boolean, reasonText: string }, onSafe: () => void, onClose: () => void }} props
 * inApp=null یعنی تماس اینترنتی برای این گفت‌وگو اصلاً نیست. safe=null یعنی تماس امن اصلاً نیست؛
 * safe.allowed=false یعنی تماس امن هست ولی الان نمی‌شود گرفت (مثلاً گفت‌وگو بسته شده)
 */
export default function VoiceCallChooser({ inApp, onInApp, safe, onSafe, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const inAppAllowed = !!inApp?.allowed;
  const safeAllowed = !!safe?.allowed;
  const notes = [inApp && !inAppAllowed ? inApp.reasonText : null, safe && !safeAllowed ? safe.reasonText : null].filter(Boolean);

  return (
    <Modal isOpen onClose={onClose} name="voice-call-chooser" title="چطور تماس بگیرید؟" className={SETTINGS_PAGE_BG}>
      <div className="flex flex-col gap-3" dir="rtl">
        <SettingsSection dividers={false} footer={notes.length ? [...new Set(notes)].join(" ") : undefined}>
          {inApp && (
            <Option
              icon={Wifi}
              iconColor="bg-blue-500"
              title="تماس اینترنتی"
              subtitle="با اینترنت. تماس ضبط می‌شود."
              suggested={inAppAllowed}
              disabled={!inAppAllowed}
              onClick={() => onInApp("voice")}
            />
          )}
          {inApp && (
            <Option
              icon={Video}
              iconColor="bg-violet-500"
              title="تماس تصویری"
              subtitle="با تصویر. تصویر و صدا ضبط می‌شود."
              disabled={!inAppAllowed}
              onClick={() => onInApp("video")}
            />
          )}
          {safe && (
            <Option
              icon={ShieldCheck}
              iconColor="bg-emerald-500"
              title="تماس امن"
              subtitle="تلفنی. شماره‌ی هیچ‌کس دیده نمی‌شود."
              suggested={safeAllowed && !inAppAllowed}
              disabled={!safeAllowed}
              onClick={onSafe}
            />
          )}
        </SettingsSection>
        <SettingsButton variant="plain" onClick={onClose}>
          انصراف
        </SettingsButton>
      </div>
    </Modal>
  );
}
