/**
 * Per-user chat lifecycle override modal (assignee → ticket owner).
 */

import { useState, useEffect, useCallback } from "react";
import {
  getChatLifecycleUserOverride,
  updateChatLifecycleUserOverride,
  clearChatLifecycleUserOverride,
} from "../api/chatLifecycleSettings";
import { showSuccessToast, showErrorToast } from "../utils/notifications";
import UserAvatar from "./UserAvatar";
import { getPazireshAvatarUrl } from "../utils/pazireshAvatarUrl";
import AppSheetModal from "./AppSheetModal";
import "../styles/app-sheet-modal.css";
import "./ChatLifecycleUserOverrideModal.css";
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
  },
  {
    value: "REQUEST_ONLY",
    title: "اول از شما اجازه بگیرد",
    hint: "درخواست بازگشایی می‌فرستد؛ شما قبول یا رد می‌کنید.",
  },
  {
    value: "READ_ONLY",
    title: "دیگر نتواند ادامه بدهد",
    hint: "نه پیام جدید، نه درخواست بازگشایی.",
  },
];

function hoursHint(hours) {
  const n = Number(hours);
  if (!Number.isFinite(n) || n <= 0) return "از لحظهٔ شروع گفتگو حساب می‌شود.";
  if (n % 24 === 0) return `از لحظهٔ شروع گفتگو. ${n} ساعت = ${n / 24} روز.`;
  return `از لحظهٔ شروع گفتگو. ${n} ساعت ≈ ${Math.round((n / 24) * 10) / 10} روز.`;
}

function Stepper({
  id,
  label,
  hint,
  value,
  placeholder,
  min = 0,
  unit,
  onChange,
  onClear,
  isCustom,
  disabled = false,
}) {
  const base =
    value != null && Number.isFinite(Number(value))
      ? Number(value)
      : Number.isFinite(Number(placeholder))
        ? Number(placeholder)
        : min;

  const bump = (delta) => {
    if (disabled) return;
    onChange(Math.max(min, base + delta));
  };

  return (
    <div className={`clu-field${disabled ? " is-disabled" : ""}`}>
      <div className="clu-field__head">
        <label htmlFor={id}>{label}</label>
        {isCustom && !disabled && (
          <button type="button" className="clu-reset" onClick={onClear}>
            برگرد به سراسری
          </button>
        )}
      </div>
      <div className="clu-stepper" dir="ltr">
        <button
          type="button"
          className="clu-stepper__btn"
          aria-label="کم کردن"
          disabled={disabled || base <= min}
          onClick={() => bump(-1)}
        >
          −
        </button>
        <div className="clu-stepper__mid">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            className="clu-stepper__input"
            placeholder={String(placeholder ?? "")}
            value={value ?? ""}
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
              if (Number.isFinite(n)) onChange(Math.max(min, n));
            }}
          />
          {unit && <span className="clu-stepper__unit">{unit}</span>}
        </div>
        <button
          type="button"
          className="clu-stepper__btn"
          aria-label="زیاد کردن"
          disabled={disabled}
          onClick={() => bump(1)}
        >
          +
        </button>
      </div>
      {hint && <p className="clu-hint">{hint}</p>}
    </div>
  );
}

function SwitchRow({ label, hint, checked, onChange, onClear, isCustom }) {
  return (
    <div className="clu-switch-row">
      <div className="clu-switch-row__text">
        <strong>{label}</strong>
        {hint && <p>{hint}</p>}
        {isCustom && (
          <button type="button" className="clu-reset" onClick={onClear}>
            برگرد به سراسری
          </button>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`clu-switch${checked ? " is-on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="clu-switch__knob" />
      </button>
    </div>
  );
}

export default function ChatLifecycleUserOverrideModal({
  userRemoteId,
  userDisplayName,
  open,
  onClose,
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [effective, setEffective] = useState({});
  const [form, setForm] = useState({});
  const [error, setError] = useState(null);
  const [hasOverride, setHasOverride] = useState(false);

  const load = useCallback(async () => {
    if (!userRemoteId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getChatLifecycleUserOverride(userRemoteId);
      setEffective(data.effective || {});
      const o = data.overrides || {};
      const next = {};
      let any = false;
      for (const f of FIELDS) {
        const v = Object.prototype.hasOwnProperty.call(o, f) ? o[f] : null;
        next[f] = v;
        if (v != null) any = true;
      }
      setForm(next);
      setHasOverride(any || data.overrides != null);
    } catch (e) {
      setError(toUserMessage(e?.message, "خطا در بارگذاری"));
    } finally {
      setLoading(false);
    }
  }, [userRemoteId]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  if (!open) return null;

  const setField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const eff = (field) =>
    form[field] != null ? form[field] : effective[field];

  const mode = eff("closed_chat_mode") || "DIRECT_REPLY";
  const lifetime = eff("auto_close_hours");
  const requireReason =
    form.require_reopen_reason != null
      ? !!form.require_reopen_reason
      : !!effective.require_reopen_reason;
  const allowRetry =
    form.allow_reopen_after_rejection != null
      ? !!form.allow_reopen_after_rejection
      : effective.allow_reopen_after_rejection !== false;

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = {};
      for (const f of FIELDS) {
        // Temporarily locked in the UI — do not write from this form.
        if (f === "auto_close_hours") continue;
        if (Object.prototype.hasOwnProperty.call(form, f)) payload[f] = form[f];
      }
      await updateChatLifecycleUserOverride(userRemoteId, payload);
      showSuccessToast("تنظیمات این کاربر ذخیره شد.");
      onClose?.();
    } catch (e) {
      showErrorToast(toUserMessage(e?.message, "خطا در ذخیره"));
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    setError(null);
    try {
      await clearChatLifecycleUserOverride(userRemoteId);
      showSuccessToast("تنظیمات اختصاصی این کاربر حذف شد.");
      onClose?.();
    } catch (e) {
      showErrorToast(toUserMessage(e?.message, "خطا در حذف"));
    } finally {
      setClearing(false);
    }
  };

  return (
    <AppSheetModal
      open={open}
      onClose={onClose}
      className="clu-modal"
      header={
        <header className="asm-header">
          <div className="asm-header__lead">
            <UserAvatar
              remoteId={userRemoteId}
              fullName={userDisplayName || ""}
              avatarUrl={
                userRemoteId != null ? getPazireshAvatarUrl(userRemoteId) : undefined
              }
              className="asm-header__media"
              alt={userDisplayName || "آواتار کاربر"}
            />
            <div className="asm-header__text">
              <h2 className="asm-header__title">
                {userDisplayName || `کاربر ${userRemoteId}`}
              </h2>
              <p className="asm-header__subtitle">تنظیم بستن گفتگو · فقط همین نفر</p>
            </div>
          </div>
          <button type="button" className="asm-header__close" onClick={onClose} aria-label="بستن">
            ×
          </button>
        </header>
      }
      footer={
        loading ? null : (
          <div className="clu-footer">
            <div className="clu-footer__primary">
              <button
                type="button"
                className="asm-btn asm-btn--primary"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? "در حال ذخیره..." : "ذخیره"}
              </button>
              <button type="button" className="asm-btn" onClick={onClose}>
                انصراف
              </button>
            </div>
            {hasOverride && (
              <button
                type="button"
                className="clu-footer__clear"
                onClick={handleClear}
                disabled={clearing}
              >
                {clearing ? "در حال حذف..." : "حذف تنظیم اختصاصی"}
              </button>
            )}
          </div>
        )
      }
    >
      {loading ? (
        <div className="clu-modal__loading">در حال بارگذاری...</div>
      ) : (
        <div className="clu-modal__body">
          {error && (
            <p className="clu-modal__error" role="alert">
              {error}
            </p>
          )}

          <section className="clu-section">
            <h3>بستن خودکار</h3>
            <Stepper
              id="clu_auto_close_hours"
              label="گفتگو بعد از چند ساعت بسته شود؟"
              hint={`${hoursHint(lifetime)} فعلاً قابل تغییر نیست.`}
              value={lifetime}
              placeholder={effective.auto_close_hours}
              min={1}
              unit="ساعت"
              onChange={() => {}}
              onClear={() => {}}
              isCustom={false}
              disabled
            />
            <Stepper
              id="clu_auto_close_idle_hours"
              label="چقدر از آخرین پیام گذشته باشد؟"
              hint="وقت بستن که رسید، اگر از آخرین پیام کمتر از این گذشته باشد، صبر می‌کند و بعد می‌بندد."
              value={form.auto_close_idle_hours}
              placeholder={effective.auto_close_idle_hours}
              min={0}
              unit="ساعت"
              onChange={(v) => setField("auto_close_idle_hours", v)}
              onClear={() => setField("auto_close_idle_hours", null)}
              isCustom={form.auto_close_idle_hours != null}
            />
          </section>

          <section className="clu-section">
            <h3>بعد از بستن گفتگو</h3>
            <p className="clu-section__desc">اگر بخواهد دوباره پیام بدهد چه شود؟</p>

            <div className="clu-modes" role="radiogroup" aria-label="رفتار بعد از بستن">
              <button
                type="button"
                role="radio"
                aria-checked={form.closed_chat_mode == null}
                className={`clu-mode${form.closed_chat_mode == null ? " is-selected" : ""}`}
                onClick={() => setField("closed_chat_mode", null)}
              >
                <span className="clu-mode__body">
                  <strong>مثل تنظیمات سراسری شما</strong>
                  <span>
                    {MODE_CARDS.find((m) => m.value === effective.closed_chat_mode)?.title ||
                      "همان چیزی که در تنظیمات کلی گذاشته‌اید"}
                  </span>
                </span>
                <span className="clu-mode__check" aria-hidden>
                  {form.closed_chat_mode == null ? "✓" : ""}
                </span>
              </button>

              {MODE_CARDS.map((card) => {
                const selected = form.closed_chat_mode === card.value;
                return (
                  <button
                    key={card.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`clu-mode${selected ? " is-selected" : ""}`}
                    onClick={() => setField("closed_chat_mode", card.value)}
                  >
                    <span className="clu-mode__body">
                      <strong>{card.title}</strong>
                      <span>{card.hint}</span>
                    </span>
                    <span className="clu-mode__check" aria-hidden>
                      {selected ? "✓" : ""}
                    </span>
                  </button>
                );
              })}
            </div>

            {mode === "DIRECT_REPLY" && (
              <Stepper
                id="clu_closed_reply_days"
                label="تا چند روز بعد از بستن بتواند پیام بفرستد؟"
                hint="بعد از این مدت دیگر پیام قبول نمی‌شود و باید گفتگوی تازه بسازد."
                value={form.closed_reply_days_limit}
                placeholder={effective.closed_reply_days_limit}
                min={1}
                unit="روز"
                onChange={(v) => setField("closed_reply_days_limit", v)}
                onClear={() => setField("closed_reply_days_limit", null)}
                isCustom={form.closed_reply_days_limit != null}
              />
            )}

            {mode === "REQUEST_ONLY" && (
              <>
                <Stepper
                  id="clu_closed_reply_days"
                  label="تا چند روز بعد از بستن بتواند درخواست بدهد؟"
                  hint="بعد از این مدت دیگر درخواست قبول نمی‌شود."
                  value={form.closed_reply_days_limit}
                  placeholder={effective.closed_reply_days_limit}
                  min={1}
                  unit="روز"
                  onChange={(v) => setField("closed_reply_days_limit", v)}
                  onClear={() => setField("closed_reply_days_limit", null)}
                  isCustom={form.closed_reply_days_limit != null}
                />
                <div className="clu-subpanel">
                  <p className="clu-subpanel__title">تنظیمات درخواست</p>
                  <SwitchRow
                    label="از او دلیل بپرس"
                    hint="باید بنویسد چرا می‌خواهد دوباره حرف بزند."
                    checked={requireReason}
                    onChange={(v) => setField("require_reopen_reason", v)}
                    onClear={() => setField("require_reopen_reason", null)}
                    isCustom={form.require_reopen_reason != null}
                  />
                  <SwitchRow
                    label="اگر رد کردید، باز هم بتواند درخواست بدهد"
                    hint="اگر خاموش باشد، بعد از یک‌بار رد دیگر درخواست نمی‌گیرد."
                    checked={allowRetry}
                    onChange={(v) => setField("allow_reopen_after_rejection", v)}
                    onClear={() => setField("allow_reopen_after_rejection", null)}
                    isCustom={form.allow_reopen_after_rejection != null}
                  />
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </AppSheetModal>
  );
}
