import { useCallback, useEffect, useState } from "react";
import { Hourglass, MessageCircleQuestion, RotateCcw, Trash2, Users } from "lucide-react";
import { SettingsActionRow, SettingsRadio, SettingsRow, SettingsSection } from "@/common/components/settings/settingsList";
import { CLOSED_CHAT_MODES } from "@/modules/doctorHome/components/profileSettings/ChatCloseRulesPanel";
import { LoadFailed, RowsSkeleton, RowSwitch, Stepper, toFaDigits } from "@/modules/doctorHome/components/profileSettings/chatSettingsUi";
import {
  clearChatLifecycleUserOverride,
  getChatLifecycleUserOverride,
  updateChatLifecycleUserOverride,
} from "../api/chatLifecycleSettings";
import { openConfirmModal } from "../utils/modals";
import { showErrorToast, showSuccessToast } from "../utils/notifications";
import { toUserMessage } from "../utils/userMessage";
import AppSheetModal from "./AppSheetModal";
import ViolationModalActions from "./ViolationModalActions";
import ViolationModalHeader from "./ViolationModalHeader";

const FIELDS = [
  "auto_close_idle_hours",
  "closed_chat_mode",
  "closed_reply_days_limit",
  "require_reopen_reason",
  "allow_reopen_after_rejection",
];

/** A stepper row; a value set for this user alone can go back to the doctor's general setting. */
function StepRow({ label, value, min, max, unit, onChange, onReset }) {
  return (
    <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-1">
      <div className="min-w-0">
        <span className="block text-[15px] leading-6 text-[#222]">{label}</span>
        {onReset && (
          <button type="button" onClick={onReset} className="flex items-center gap-1 text-[12.5px] leading-5 text-primary">
            <RotateCcw size={13} aria-hidden />
            مثل تنظیمات کلی
          </button>
        )}
      </div>
      <Stepper label={label} value={value} min={min} max={max} unit={unit} onChange={onChange} />
    </div>
  );
}

/**
 * Chat header → «تنظیمات بستن برای این کاربر» (a sheet over the chat): the rules of the profile's «بستن گفت‌وگو» for one
 * person. A field left null follows the doctor's general setting. The chat's total lifetime stays
 * shown but not editable here (the service does not take it per user yet).
 */
export default function ChatLifecycleUserOverrideSheet({ open, onClose, userRemoteId, userDisplayName }) {
  const [effective, setEffective] = useState(null);
  const [form, setForm] = useState({});
  const [hasOverride, setHasOverride] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const data = await getChatLifecycleUserOverride(userRemoteId);
      const overrides = data.overrides || {};
      setForm(Object.fromEntries(FIELDS.map((field) => [field, overrides[field] ?? null])));
      setHasOverride(data.overrides != null || FIELDS.some((field) => overrides[field] != null));
      setEffective(data.effective || {});
    } catch {
      setFailed(true);
    }
  }, [userRemoteId]);

  useEffect(() => {
    if (!open) return;
    setEffective(null);
    load();
  }, [open, load]);

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const value = (field) => form[field] ?? effective?.[field];

  const save = async () => {
    setSaving(true);
    try {
      await updateChatLifecycleUserOverride(userRemoteId, form);
      showSuccessToast("تنظیمات این کاربر ذخیره شد.");
      onClose();
    } catch (e) {
      showErrorToast(toUserMessage(e?.message, "ذخیره نشد."));
    } finally {
      setSaving(false);
    }
  };

  const askClear = () =>
    openConfirmModal({
      title: "حذف تنظیم اختصاصی",
      children: "تنظیمات اختصاصی این کاربر حذف می‌شود و دوباره از تنظیمات کلی پیروی می‌کند.",
      labels: { confirm: "حذف", cancel: "انصراف" },
      confirmProps: { color: "red" },
      onConfirm: clear,
    });

  const clear = async () => {
    setClearing(true);
    try {
      await clearChatLifecycleUserOverride(userRemoteId);
      showSuccessToast("تنظیمات اختصاصی این کاربر حذف شد.");
      onClose();
    } catch (e) {
      showErrorToast(toUserMessage(e?.message, "حذف نشد."));
    } finally {
      setClearing(false);
    }
  };

  const ready = !!effective;
  const mode = ready ? value("closed_chat_mode") || "DIRECT_REPLY" : null;
  const generalMode = CLOSED_CHAT_MODES.find((item) => item.value === effective?.closed_chat_mode);
  const lifetimeHours = Number(effective?.auto_close_hours);
  const lifetime = !Number.isFinite(lifetimeHours) || lifetimeHours <= 0
    ? null
    : lifetimeHours % 24 === 0
      ? `${toFaDigits(lifetimeHours / 24)} روز`
      : `${toFaDigits(lifetimeHours)} ساعت`;

  return (
    <AppSheetModal
      open={open}
      onClose={onClose}
      grouped
      header={
        <ViolationModalHeader
          remoteId={userRemoteId}
          fullName={userDisplayName || "کاربر"}
          title="بستن گفت‌وگو"
          subtitle="فقط برای همین کاربر"
          onClose={onClose}
        />
      }
      footer={ready ? <ViolationModalActions danger={false} submitLabel="ذخیره" submitting={saving} onSubmit={save} /> : null}
    >
      <div className="flex flex-col gap-3 pb-1">
        {failed ? (
          <LoadFailed onRetry={load} />
        ) : !ready ? (
          <RowsSkeleton rows={4} />
        ) : (
          <>
            <SettingsSection
              title="زمان بسته شدن"
              footer="گفت‌وگو بعد از پایان «مدت گفت‌وگو» بسته می‌شود، به شرطی که چند ساعت پیامی در آن نیامده باشد."
            >
              {lifetime && <SettingsRow title="مدت گفت‌وگو از شروع" value={lifetime} />}
              <StepRow
                label="بدون پیام، چند ساعت؟"
                value={Number(value("auto_close_idle_hours") ?? 0)}
                min={0}
                max={240}
                unit="ساعت"
                onChange={(hours) => set({ auto_close_idle_hours: hours })}
                onReset={form.auto_close_idle_hours != null ? () => set({ auto_close_idle_hours: null }) : undefined}
              />
            </SettingsSection>

            <SettingsSection title="بعد از بسته شدن، این کاربر..." dividers={false}>
              <SettingsRow
                icon={Users}
                iconColor="bg-slate-500"
                title="مثل تنظیمات کلی"
                subtitle={generalMode?.title}
                onClick={() => set({ closed_chat_mode: null })}
                end={<SettingsRadio checked={form.closed_chat_mode == null} />}
              />
              {CLOSED_CHAT_MODES.map((item) => (
                <SettingsRow
                  key={item.value}
                  icon={item.icon}
                  iconColor={item.color}
                  title={item.title}
                  subtitle={item.hint}
                  onClick={() => set({ closed_chat_mode: item.value })}
                  end={<SettingsRadio checked={form.closed_chat_mode === item.value} />}
                />
              ))}
            </SettingsSection>

            {(mode === "DIRECT_REPLY" || mode === "REQUEST_ONLY") && (
              <SettingsSection title={mode === "DIRECT_REPLY" ? "مهلت پیام دادن" : "مهلت درخواست"}>
                <StepRow
                  label={mode === "DIRECT_REPLY" ? "تا چند روز بعد از بستن" : "تا چند روز بعد از بستن بتواند درخواست بدهد"}
                  value={Number(value("closed_reply_days_limit") ?? 1)}
                  min={1}
                  max={240}
                  unit="روز"
                  onChange={(days) => set({ closed_reply_days_limit: days })}
                  onReset={form.closed_reply_days_limit != null ? () => set({ closed_reply_days_limit: null }) : undefined}
                />
              </SettingsSection>
            )}

            {mode === "REQUEST_ONLY" && (
              <SettingsSection title="تنظیمات درخواست" dividers={false}>
                <SettingsRow
                  icon={Hourglass}
                  iconColor="bg-blue-500"
                  title="از او دلیل بپرس"
                  onClick={() => set({ require_reopen_reason: !value("require_reopen_reason") })}
                  end={
                    <RowSwitch
                      checked={!!value("require_reopen_reason")}
                      label="از او دلیل بپرس"
                      onChange={(on) => set({ require_reopen_reason: on })}
                    />
                  }
                />
                <SettingsRow
                  icon={MessageCircleQuestion}
                  iconColor="bg-violet-500"
                  title="بعد از رد کردن، باز هم بتواند درخواست بدهد"
                  onClick={() => set({ allow_reopen_after_rejection: value("allow_reopen_after_rejection") === false })}
                  end={
                    <RowSwitch
                      checked={value("allow_reopen_after_rejection") !== false}
                      label="بعد از رد کردن، باز هم بتواند درخواست بدهد"
                      onChange={(on) => set({ allow_reopen_after_rejection: on })}
                    />
                  }
                />
              </SettingsSection>
            )}

            {hasOverride && (
              <SettingsSection footer="با این کار، این کاربر دوباره از تنظیمات کلی پیروی می‌کند.">
                <SettingsActionRow icon={Trash2} title="حذف تنظیم اختصاصی" loading={clearing} onClick={askClear} />
              </SettingsSection>
            )}
          </>
        )}
      </div>
    </AppSheetModal>
  );
}
