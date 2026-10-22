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
import classNames from "@/common/utils/classNames";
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

const MUTED = "text-[color:var(--asm-muted)]";
const LINE = "border-[color:var(--asm-line)]";
const CTRL_BG = "bg-[color-mix(in_srgb,var(--asm-bg)_80%,transparent)]";
const RESET_BTN =
  "clu-reset cursor-pointer border-0 bg-transparent p-0 text-[0.72rem] font-bold text-primary";

const modeClass = (selected) =>
  classNames(
    "clu-mode grid w-full cursor-pointer grid-cols-[1fr_auto] items-center gap-2 rounded-[10px] border-[1.5px] px-2.5 py-2 text-start text-inherit",
    selected ? "is-selected border-primary bg-primary/[0.07]" : classNames(LINE, CTRL_BG)
  );
const checkClass = (selected) =>
  classNames(
    "clu-mode__check grid size-[22px] place-items-center rounded-full text-[0.72rem] font-extrabold text-white",
    selected && "bg-primary"
  );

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
    <div className={classNames("clu-field", disabled && "is-disabled pointer-events-none opacity-[0.72]")}>
      <div className="clu-field__head mb-2 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[0.88rem] font-bold">{label}</label>
        {isCustom && !disabled && (
          <button type="button" className={RESET_BTN} onClick={onClear}>
            برگرد به سراسری
          </button>
        )}
      </div>
      <div className="clu-stepper grid grid-cols-[44px_1fr_44px] items-stretch gap-2" dir="ltr">
        <button
          type="button"
          className={classNames("clu-stepper__btn h-10 cursor-pointer touch-manipulation rounded-xl border text-[1.2rem] font-bold text-[color:var(--asm-text)] [-webkit-tap-highlight-color:transparent] enabled:active:scale-[0.96] disabled:cursor-default disabled:opacity-35", LINE, CTRL_BG)}
          aria-label="کم کردن"
          disabled={disabled || base <= min}
          onClick={() => bump(-1)}
        >
          −
        </button>
        <div className={classNames("clu-stepper__mid flex min-h-10 flex-col items-center justify-center rounded-xl border px-2 py-0.5 focus-within:border-primary/50 focus-within:shadow-[0_0_0_3px_rgba(56,97,251,0.12)]", LINE, disabled ? "bg-[color-mix(in_srgb,var(--asm-bg)_70%,#e2e8f0)]" : CTRL_BG)}>
          <input
            id={id}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            className="clu-stepper__input w-full border-0 bg-transparent p-0 text-center text-[1.15rem] font-extrabold text-[color:var(--asm-text)] focus:outline-none"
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
          {unit && <span className={classNames("clu-stepper__unit text-[0.7rem] font-bold", MUTED)}>{unit}</span>}
        </div>
        <button
          type="button"
          className={classNames("clu-stepper__btn h-10 cursor-pointer touch-manipulation rounded-xl border text-[1.2rem] font-bold text-[color:var(--asm-text)] [-webkit-tap-highlight-color:transparent] enabled:active:scale-[0.96] disabled:cursor-default disabled:opacity-35", LINE, CTRL_BG)}
          aria-label="زیاد کردن"
          disabled={disabled}
          onClick={() => bump(1)}
        >
          +
        </button>
      </div>
      {hint && <p className={classNames("clu-hint mb-0 mt-2 text-[0.78rem] leading-normal", MUTED)}>{hint}</p>}
    </div>
  );
}

function SwitchRow({ label, hint, checked, onChange, onClear, isCustom }) {
  return (
    <div className="clu-switch-row flex items-start justify-between gap-3">
      <div className="clu-switch-row__text min-w-0">
        <strong className="block text-[0.86rem] font-bold">{label}</strong>
        {hint && <p className={classNames("mb-0 mt-1 text-[0.75rem] leading-[1.45]", MUTED)}>{hint}</p>}
        {isCustom && (
          <button type="button" className={RESET_BTN} onClick={onClear}>
            برگرد به سراسری
          </button>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={classNames("clu-switch relative h-7 w-12 shrink-0 cursor-pointer rounded-full border-0 p-0 [direction:ltr]", checked ? "is-on bg-primary" : "bg-slate-300")}
        onClick={() => onChange(!checked)}
      >
        <span className={classNames("clu-switch__knob absolute left-[3px] top-[3px] size-[22px] rounded-full bg-white shadow-[0_1px_4px_rgba(15,23,42,0.2)] transition-transform duration-[180ms] ease-in-out", checked && "translate-x-5")} />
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
          <div className={classNames("clu-footer flex shrink-0 flex-col gap-2 border-t pb-[max(14px,env(safe-area-inset-bottom,0px))] pt-3", LINE)}>
            <div className="clu-footer__primary grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-2 [&_.asm-btn]:w-full [&_.asm-btn]:flex-none [&_.asm-btn]:whitespace-nowrap">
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
                className={classNames("clu-footer__clear cursor-pointer border-0 bg-transparent px-1 pb-0.5 pt-1.5 text-center text-[0.78rem] font-bold leading-[1.4] enabled:hover:text-red-700 disabled:cursor-default disabled:opacity-50", MUTED)}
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
        <div className={classNames("clu-modal__loading px-3 py-9 text-center", MUTED)}>در حال بارگذاری...</div>
      ) : (
        <div className="clu-modal__body flex flex-col gap-3 pb-1">
          {error && (
            <p className="clu-modal__error m-0 rounded-xl border border-red-700/15 bg-red-50 px-3 py-2.5 text-[0.85rem] text-red-700 [[data-theme=dark]_&]:border-red-400/25 [[data-theme=dark]_&]:bg-red-900/30 [[data-theme=dark]_&]:text-red-200" role="alert">
              {error}
            </p>
          )}

          <section className={classNames("clu-section flex flex-col gap-3 rounded-[14px] border bg-[var(--asm-bg-soft)] p-3", LINE)}>
            <h3 className="m-0 text-[0.88rem] font-extrabold">بستن خودکار</h3>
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

          <section className={classNames("clu-section flex flex-col gap-3 rounded-[14px] border bg-[var(--asm-bg-soft)] p-3", LINE)}>
            <h3 className="m-0 text-[0.88rem] font-extrabold">بعد از بستن گفتگو</h3>
            <p className={classNames("clu-section__desc -mt-2 mb-0 text-[0.76rem]", MUTED)}>اگر بخواهد دوباره پیام بدهد چه شود؟</p>

            <div className="clu-modes flex flex-col gap-2" role="radiogroup" aria-label="رفتار بعد از بستن">
              <button
                type="button"
                role="radio"
                aria-checked={form.closed_chat_mode == null}
                className={modeClass(form.closed_chat_mode == null)}
                onClick={() => setField("closed_chat_mode", null)}
              >
                <span className="clu-mode__body flex min-w-0 flex-col gap-0.5">
                  <strong className="text-[0.88rem] font-bold">مثل تنظیمات سراسری شما</strong>
                  <span className={classNames("text-[0.75rem] leading-[1.45]", MUTED)}>
                    {MODE_CARDS.find((m) => m.value === effective.closed_chat_mode)?.title ||
                      "همان چیزی که در تنظیمات کلی گذاشته‌اید"}
                  </span>
                </span>
                <span className={checkClass(form.closed_chat_mode == null)} aria-hidden>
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
                    className={modeClass(selected)}
                    onClick={() => setField("closed_chat_mode", card.value)}
                  >
                    <span className="clu-mode__body flex min-w-0 flex-col gap-0.5">
                      <strong className="text-[0.88rem] font-bold">{card.title}</strong>
                      <span className={classNames("text-[0.75rem] leading-[1.45]", MUTED)}>{card.hint}</span>
                    </span>
                    <span className={checkClass(selected)} aria-hidden>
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
                <div className="clu-subpanel flex flex-col gap-3 rounded-xl border border-dashed border-primary/30 bg-primary/5 p-3">
                  <p className="clu-subpanel__title m-0 text-[0.75rem] font-bold text-primary">تنظیمات درخواست</p>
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
