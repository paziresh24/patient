/**
 * Chat lifecycle settings – when chats auto-close and what happens after.
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  getChatLifecycleSettings,
  updateChatLifecycleSettings,
} from "../api/chatLifecycleSettings";
import { showSuccessToast, showErrorToast } from "../utils/notifications";
import VoiceCallSettingsCard from "../voiceCall/VoiceCallSettingsCard";
import classNames from "@/common/utils/classNames";
import {
  SettingsPage,
  SettingsCard,
  SwitchRow,
  Note,
  ActionButton,
  TextButton,
  SettingsLoading,
} from "./settings/SettingsShell";
import { SettingsRadio } from "@/common/components/settings/settingsList";
import { toUserMessage } from "../utils/userMessage";

const FIELDS = [
  "auto_close_hours",
  "auto_close_idle_hours",
  "closed_chat_mode",
  "closed_reply_days_limit",
  "require_reopen_reason",
  "allow_reopen_after_rejection",
];

const MODE_CARDS = [
  {
    value: "DIRECT_REPLY",
    title: "می تواند مستقیم پیام بفرستد",
    hint: "با همان پیام، گفتگو دوباره باز می‌شود.",
    icon: "reply",
  },
  {
    value: "REQUEST_ONLY",
    title: "اول از شما اجازه بگیرد",
    hint: "درخواست بازگشایی می‌فرستد؛ شما قبول یا رد می‌کنید.",
    icon: "ask",
  },
  {
    value: "READ_ONLY",
    title: "دیگر نتواند ادامه بدهد",
    hint: "نه پیام جدید، نه درخواست بازگشایی.",
    icon: "lock",
  },
];

function effectiveValue(formVal, defaultVal) {
  return formVal != null ? formVal : defaultVal;
}

function ModeIcon({ type }) {
  if (type === "reply") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    );
  }
  if (type === "ask") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="12" cy="12" r="10" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function NumberField({
  id,
  label,
  hint,
  value,
  placeholder,
  min = 0,
  step = 1,
  unit,
  onChange,
  onReset,
  isCustom,
  disabled = false,
}) {
  const displayValue = value ?? "";
  const base =
    value != null && Number.isFinite(Number(value))
      ? Number(value)
      : Number.isFinite(Number(placeholder))
        ? Number(placeholder)
        : min;

  const bump = (delta) => {
    if (disabled) return;
    const next = Math.max(min, base + delta);
    onChange(next);
  };

  const stepperBtn =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#222] active:bg-slate-200 disabled:opacity-40";

  return (
    <div className={classNames("flex flex-col gap-2", disabled && "opacity-60")}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[14px] font-medium leading-6 text-[#222]">
          {label}
        </label>
        {isCustom && !disabled && <TextButton onClick={onReset}>برگرد به پیش‌فرض</TextButton>}
      </div>
      <div className="flex items-center gap-2" dir="ltr">
        <button
          type="button"
          className={stepperBtn}
          aria-label="کم کردن"
          disabled={disabled || base <= min}
          onClick={() => bump(-step)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="M5 12h14" />
          </svg>
        </button>
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-primary">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            className="min-w-0 flex-1 bg-transparent text-center text-[16px] text-[#222] outline-none placeholder:text-[#a3a3a3]"
            placeholder={String(placeholder ?? "")}
            value={displayValue}
            disabled={disabled}
            readOnly={disabled}
            onChange={(e) => {
              if (disabled) return;
              const raw = e.target.value.replace(/[^\d]/g, "");
              if (raw === "") {
                onChange(null);
                return;
              }
              const n = parseInt(raw, 10);
              if (!Number.isFinite(n)) return;
              onChange(Math.max(min, n));
            }}
          />
          {unit && <span className="shrink-0 text-[13px] text-[#8a8a8a]">{unit}</span>}
        </div>
        <button
          type="button"
          className={stepperBtn}
          aria-label="زیاد کردن"
          disabled={disabled}
          onClick={() => bump(step)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>
      {hint && <p className="text-[12.5px] leading-5 text-[#767c86]">{hint}</p>}
    </div>
  );
}

function LifecycleSwitchRow({ id, label, hint, checked, onChange, onReset, isCustom }) {
  return (
    <SwitchRow
      title={label}
      desc={hint}
      label={label}
      checked={checked}
      onChange={onChange}
      extra={isCustom ? <TextButton className="mt-1" onClick={onReset}>برگرد به پیش‌فرض</TextButton> : null}
    />
  );
}

export default function ChatLifecycleSettingsPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [defaults, setDefaults] = useState({});
  const [form, setForm] = useState({});
  const [dirty, setDirty] = useState(false);

  const applyBundle = useCallback((data) => {
    const d = data.defaults || {};
    const g = data.global || {};
    setDefaults(d);
    const next = {};
    for (const f of FIELDS) {
      next[f] = Object.prototype.hasOwnProperty.call(g, f) ? g[f] : null;
    }
    setForm(next);
    setDirty(false);
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getChatLifecycleSettings();
      applyBundle(data);
    } catch (e) {
      if (e?.status === 403) {
        navigate("/chats", { replace: true });
        return;
      }
      setError(toUserMessage(e?.message, "خطا در بارگذاری تنظیمات"));
    } finally {
      setLoading(false);
    }
  }, [navigate, applyBundle]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setDirty(true);
  };

  const inheritField = (field) => {
    setForm((prev) => ({ ...prev, [field]: null }));
    setDirty(true);
  };

  const lifetime = effectiveValue(form.auto_close_hours, defaults.auto_close_hours);
  const idle = effectiveValue(form.auto_close_idle_hours, defaults.auto_close_idle_hours);
  const mode = effectiveValue(form.closed_chat_mode, defaults.closed_chat_mode);
  const daysLimit = effectiveValue(
    form.closed_reply_days_limit,
    defaults.closed_reply_days_limit
  );
  const requireReason = effectiveValue(
    form.require_reopen_reason,
    defaults.require_reopen_reason
  );
  const allowRetry = effectiveValue(
    form.allow_reopen_after_rejection,
    defaults.allow_reopen_after_rejection !== false
  );

  const summaryLine = useMemo(() => {
    const modeLabel =
      MODE_CARDS.find((m) => m.value === mode)?.title || "—";
    return `گفتگو حدود ${lifetime ?? "—"} ساعت بعد از شروع بسته می‌شود. بعد از بستن: ${modeLabel}`;
  }, [lifetime, mode]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = {};
      for (const f of FIELDS) {
        // Temporarily locked in the UI — do not write from this form.
        if (f === "auto_close_hours") continue;
        if (Object.prototype.hasOwnProperty.call(form, f)) {
          payload[f] = form[f];
        }
      }
      const data = await updateChatLifecycleSettings(payload);
      applyBundle(data);
      showSuccessToast("ذخیره شد.");
    } catch (e) {
      if (e?.status === 403) {
        navigate("/chats", { replace: true });
        return;
      }
      showErrorToast(toUserMessage(e?.message, "خطا در ذخیره"));
    } finally {
      setSaving(false);
    }
  };

  const pageProps = {
    title: "بستن گفتگو",
    onBack: () => navigate(-1),
    className: "cl-settings",
  };

  if (loading) {
    return (
      <SettingsPage {...pageProps}>
        <SettingsLoading />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      {...pageProps}
      footer={
        <ActionButton onClick={handleSave} disabled={saving || !dirty} loading={saving}>
          {saving ? "در حال ذخیره..." : "ذخیره"}
        </ActionButton>
      }
    >
      <p className="px-1 text-[13px] leading-[22px] text-[#767c86]">
        مشخص کنید گفتگوها کی بسته شوند و بعد از آن طرف مقابل چه کاری بتواند انجام دهد.
      </p>
      <p className="px-1 text-[13px] font-medium leading-[22px] text-[#222]" aria-live="polite">
        {summaryLine}
      </p>

      {error && (
        <Note tone="error" role="alert">
          {error}
        </Note>
      )}

      <SettingsCard title="۱. بستن خودکار" desc="زمان از شروع گفتگو حساب می‌شود.">
        <NumberField
          id="auto_close_hours"
          label="گفتگو بعد از چند ساعت بسته شود؟"
          hint={(() => {
            const hours = Number(lifetime);
            if (!Number.isFinite(hours) || hours <= 0) {
              return "از لحظهٔ شروع گفتگو حساب می‌شود. فعلاً قابل تغییر نیست.";
            }
            if (hours % 24 === 0) {
              return `از لحظهٔ شروع گفتگو. ${hours} ساعت = ${hours / 24} روز. فعلاً قابل تغییر نیست.`;
            }
            const approxDays = Math.round((hours / 24) * 10) / 10;
            return `از لحظهٔ شروع گفتگو. ${hours} ساعت ≈ ${approxDays} روز. فعلاً قابل تغییر نیست.`;
          })()}
          value={lifetime}
          placeholder={defaults.auto_close_hours}
          min={1}
          unit="ساعت"
          step={1}
          onChange={() => {}}
          onReset={() => {}}
          isCustom={false}
          disabled
        />

        <NumberField
          id="auto_close_idle_hours"
          label="چقدر از آخرین پیام گذشته باشد؟"
          hint="وقت بستن که رسید، اگر از آخرین پیام کمتر از این گذشته باشد، صبر می‌کند و بعد می‌بندد."
          value={form.auto_close_idle_hours}
          placeholder={defaults.auto_close_idle_hours}
          min={0}
          unit="ساعت"
          onChange={(v) => setField("auto_close_idle_hours", v)}
          onReset={() => inheritField("auto_close_idle_hours")}
          isCustom={form.auto_close_idle_hours != null}
        />
      </SettingsCard>

      <SettingsCard title="۲. بعد از بستن گفتگو" desc="اگر طرف مقابل بخواهد دوباره پیام بدهد چه شود؟">
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="رفتار بعد از بستن">
          {MODE_CARDS.map((card) => {
            const selected = mode === card.value;
            return (
              <button
                key={card.value}
                type="button"
                role="radio"
                aria-checked={selected}
                className={classNames(
                  "flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-start transition-colors active:bg-black/[0.04]",
                  selected ? "border-primary bg-primary/5" : "border-slate-200 bg-white"
                )}
                onClick={() => setField("closed_chat_mode", card.value)}
              >
                <span
                  className={classNames(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                    selected ? "bg-primary text-white" : "bg-slate-100 text-[#6d7883]"
                  )}
                >
                  <ModeIcon type={card.icon} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <strong className="text-[15px] font-medium leading-6 text-[#222]">{card.title}</strong>
                  <span className="text-[12.5px] leading-5 text-[#767c86]">{card.hint}</span>
                </span>
                <SettingsRadio checked={selected} />
              </button>
            );
          })}
        </div>
        {form.closed_chat_mode != null && (
          <TextButton className="self-start" onClick={() => inheritField("closed_chat_mode")}>
            بازگشت به حالت پیش‌فرض
          </TextButton>
        )}

        {mode === "DIRECT_REPLY" && (
          <NumberField
            id="closed_reply_days_limit"
            label="تا چند روز بعد از بستن بتواند پیام بفرستد؟"
            hint="بعد از این مدت دیگر پیام قبول نمی‌شود و باید گفتگوی تازه بسازد."
            value={form.closed_reply_days_limit}
            placeholder={defaults.closed_reply_days_limit}
            min={1}
            unit="روز"
            onChange={(v) => setField("closed_reply_days_limit", v)}
            onReset={() => inheritField("closed_reply_days_limit")}
            isCustom={form.closed_reply_days_limit != null}
          />
        )}

        {mode === "REQUEST_ONLY" && (
          <NumberField
            id="closed_reply_days_limit"
            label="تا چند روز بعد از بستن بتواند درخواست بدهد؟"
            hint="بعد از این مدت دیگر درخواست قبول نمی‌شود."
            value={form.closed_reply_days_limit}
            placeholder={defaults.closed_reply_days_limit}
            min={1}
            unit="روز"
            onChange={(v) => setField("closed_reply_days_limit", v)}
            onReset={() => inheritField("closed_reply_days_limit")}
            isCustom={form.closed_reply_days_limit != null}
          />
        )}

        {mode === "REQUEST_ONLY" && (
          <div className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3">
            <p className="text-[13px] font-semibold text-primary">تنظیمات درخواست</p>
            <LifecycleSwitchRow
              id="require_reopen_reason"
              label="از او دلیل بپرس"
              hint="باید بنویسد چرا می‌خواهد دوباره حرف بزند."
              checked={!!requireReason}
              onChange={(v) => setField("require_reopen_reason", v)}
              onReset={() => inheritField("require_reopen_reason")}
              isCustom={form.require_reopen_reason != null}
            />
            <LifecycleSwitchRow
              id="allow_reopen_after_rejection"
              label="اگر رد کردید، باز هم بتواند درخواست بدهد"
              hint="اگر خاموش باشد، بعد از یک‌بار رد دیگر درخواست نمی‌گیرد."
              checked={!!allowRetry}
              onChange={(v) => setField("allow_reopen_after_rejection", v)}
              onReset={() => inheritField("allow_reopen_after_rejection")}
              isCustom={form.allow_reopen_after_rejection != null}
            />
          </div>
        )}
      </SettingsCard>

      <VoiceCallSettingsCard />
    </SettingsPage>
  );
}
