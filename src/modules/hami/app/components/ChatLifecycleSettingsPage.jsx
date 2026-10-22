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
import "./ChatLifecycleSettingsPage.css";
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

  return (
    <div className={`cl-settings__field${disabled ? " is-disabled" : ""}`}>
      <div className="cl-settings__field-head">
        <label htmlFor={id}>{label}</label>
        {isCustom && !disabled && (
          <button type="button" className="cl-settings__reset" onClick={onReset}>
            برگرد به پیش‌فرض
          </button>
        )}
      </div>
      <div className="cl-settings__stepper" dir="ltr">
        <button
          type="button"
          className="cl-settings__stepper-btn"
          aria-label="کم کردن"
          disabled={disabled || base <= min}
          onClick={() => bump(-step)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="M5 12h14" />
          </svg>
        </button>
        <div className="cl-settings__stepper-mid">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            className="cl-settings__stepper-input"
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
          {unit && <span className="cl-settings__stepper-unit">{unit}</span>}
        </div>
        <button
          type="button"
          className="cl-settings__stepper-btn"
          aria-label="زیاد کردن"
          disabled={disabled}
          onClick={() => bump(step)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>
      {hint && <p className="cl-settings__hint">{hint}</p>}
    </div>
  );
}

function SwitchRow({ id, label, hint, checked, onChange, onReset, isCustom }) {
  return (
    <div className="cl-settings__switch-row">
      <div className="cl-settings__switch-text">
        <label htmlFor={id}>{label}</label>
        {hint && <p>{hint}</p>}
        {isCustom && (
          <button type="button" className="cl-settings__reset" onClick={onReset}>
            برگرد به پیش‌فرض
          </button>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className={`cl-settings__switch${checked ? " is-on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="cl-settings__switch-knob" />
      </button>
    </div>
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

  if (loading) {
    return (
      <div className="cl-settings" dir="rtl">
        <header className="cl-settings__topbar">
          <button type="button" className="cl-settings__back" onClick={() => navigate(-1)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
            بازگشت
          </button>
        </header>
        <div className="cl-settings__loading">
          <span className="cl-settings__loading-dot" />
          در حال بارگذاری...
        </div>
      </div>
    );
  }

  return (
    <div className="cl-settings" dir="rtl">
      <header className="cl-settings__topbar">
        <button type="button" className="cl-settings__back" onClick={() => navigate(-1)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
          بازگشت
        </button>
      </header>

      <div className="cl-settings__scroll">
        <div className="cl-settings__hero cl-settings__hero--banner">
          <div className="cl-settings__hero-glow" aria-hidden />
          <div className="cl-settings__hero-icon" aria-hidden>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <h1 className="cl-settings__hero-title">بستن گفتگو</h1>
          <p className="cl-settings__hero-lead">
            مشخص کنید گفتگوها کی بسته شوند و بعد از آن طرف مقابل چه کاری بتواند انجام دهد.
          </p>
        </div>
        <p className="cl-settings__summary" aria-live="polite">
          {summaryLine}
        </p>

        {error && (
          <div className="cl-settings__error" role="alert">
            {error}
          </div>
        )}

        <section className="cl-settings__card">
          <div className="cl-settings__card-head">
            <span className="cl-settings__step">۱</span>
            <div>
              <h2>بستن خودکار</h2>
              <p>زمان از شروع گفتگو حساب می‌شود.</p>
            </div>
          </div>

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
        </section>

        <section className="cl-settings__card">
          <div className="cl-settings__card-head">
            <span className="cl-settings__step">۲</span>
            <div>
              <h2>بعد از بستن گفتگو</h2>
              <p>اگر طرف مقابل بخواهد دوباره پیام بدهد چه شود؟</p>
            </div>
          </div>

          <div className="cl-settings__modes" role="radiogroup" aria-label="رفتار بعد از بستن">
            {MODE_CARDS.map((card) => {
              const selected = mode === card.value;
              return (
                <button
                  key={card.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`cl-settings__mode${selected ? " is-selected" : ""}`}
                  onClick={() => setField("closed_chat_mode", card.value)}
                >
                  <span className="cl-settings__mode-icon">
                    <ModeIcon type={card.icon} />
                  </span>
                  <span className="cl-settings__mode-body">
                    <strong>{card.title}</strong>
                    <span>{card.hint}</span>
                  </span>
                  <span className="cl-settings__mode-check" aria-hidden>
                    {selected ? "✓" : ""}
                  </span>
                </button>
              );
            })}
          </div>
          {form.closed_chat_mode != null && (
            <button
              type="button"
              className="cl-settings__reset cl-settings__reset--block"
              onClick={() => inheritField("closed_chat_mode")}
            >
              بازگشت به حالت پیش‌فرض
            </button>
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
            <div className="cl-settings__subpanel">
              <p className="cl-settings__subpanel-title">تنظیمات درخواست</p>
              <SwitchRow
                id="require_reopen_reason"
                label="از او دلیل بپرس"
                hint="باید بنویسد چرا می‌خواهد دوباره حرف بزند."
                checked={!!requireReason}
                onChange={(v) => setField("require_reopen_reason", v)}
                onReset={() => inheritField("require_reopen_reason")}
                isCustom={form.require_reopen_reason != null}
              />
              <SwitchRow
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
        </section>

        <VoiceCallSettingsCard />

        <div className="cl-settings__footer-spacer" />
      </div>

      <div className={`cl-settings__footer${dirty ? " is-dirty" : ""}`}>
        <button
          type="button"
          className="cl-settings__save"
          onClick={handleSave}
          disabled={saving || !dirty}
        >
          {saving ? "در حال ذخیره..." : "ذخیره"}
        </button>
      </div>
    </div>
  );
}
