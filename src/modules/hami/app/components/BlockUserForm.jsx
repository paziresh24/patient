import { useState } from "react";
import {
  BLOCK_DURATION_PRESETS,
  DEFAULT_BLOCK_DURATION_PRESET_ID,
} from "../constants/blockReasons";
import {
  VIOLATION_REASONS,
  getViolationReasonById,
} from "../constants/violationReasons";
import { blockUser as blockUserApi } from "../api/blockUser";
import {
  buildReportMessagePayload,
  reportMessage,
} from "../api/reportMessage";
import AppSheetModal from "./AppSheetModal";
import ViolationModalHeader from "./ViolationModalHeader";
import ViolationReasonList from "./ViolationReasonList";
import ViolationModalActions from "./ViolationModalActions";
import ViolationCompanionAction from "./ViolationCompanionAction";
import "../styles/app-sheet-modal.css";
import "./ViolationActionModal.css";
import "./BlockUserForm.css";
import { toUserMessage } from "../utils/userMessage";

function DurationIconTemporary() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DurationIconPermanent() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 3v18" strokeLinecap="round" />
      <path d="M5.5 8.5c1.2-2.2 3.4-3.5 6.5-3.5s5.3 1.3 6.5 3.5" strokeLinecap="round" />
      <path d="M5.5 15.5c1.2 2.2 3.4 3.5 6.5 3.5s5.3-1.3 6.5-3.5" strokeLinecap="round" />
    </svg>
  );
}

export function ViolationDurationPicker({
  durationType,
  setDurationType,
  durationPresetId,
  setDurationPresetId,
  disabled,
}) {
  return (
    <div className="block-duration">
      <span className="asm-section-label">مدت مسدود کردن</span>
      <div className="block-duration__track" role="radiogroup" aria-label="مدت مسدود کردن">
        <button
          type="button"
          role="radio"
          aria-checked={durationType === "temporary"}
          className={`block-duration__option${durationType === "temporary" ? " block-duration__option--active" : ""}`}
          onClick={() => setDurationType("temporary")}
          disabled={disabled}
        >
          <span className="block-duration__option-icon block-duration__option-icon--temporary">
            <DurationIconTemporary />
          </span>
          <span className="block-duration__option-text">
            <span className="block-duration__option-title">موقت</span>
            <span className="block-duration__option-desc">با مدت مشخص</span>
          </span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={durationType === "permanent"}
          className={`block-duration__option${durationType === "permanent" ? " block-duration__option--active" : ""}`}
          onClick={() => setDurationType("permanent")}
          disabled={disabled}
        >
          <span className="block-duration__option-icon block-duration__option-icon--permanent">
            <DurationIconPermanent />
          </span>
          <span className="block-duration__option-text">
            <span className="block-duration__option-title">دائمی</span>
            <span className="block-duration__option-desc">تا لغو توسط شما</span>
          </span>
        </button>
      </div>
      {durationType === "temporary" && (
        <div className="block-duration__presets" role="radiogroup" aria-label="مدت موقت">
          {BLOCK_DURATION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={durationPresetId === preset.id}
              className={`block-duration__preset${durationPresetId === preset.id ? " block-duration__preset--active" : ""}`}
              onClick={() => setDurationPresetId(preset.id)}
              disabled={disabled}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BlockUserForm({
  open = true,
  ticketId,
  blockedRemoteId,
  targetUserName = "",
  reportMessageContext = null,
  onDone,
  onClose,
}) {
  const name = targetUserName?.trim() || "این کاربر";
  const canAlsoReport = !!reportMessageContext?.message;
  const reportPreview =
    (reportMessageContext?.message?.body || reportMessageContext?.message?.content || "")
      .toString()
      .trim();

  const [reasonId, setReasonId] = useState(VIOLATION_REASONS[0]?.id ?? "");
  const [durationType, setDurationType] = useState("permanent");
  const [durationPresetId, setDurationPresetId] = useState(DEFAULT_BLOCK_DURATION_PRESET_ID);
  const [alsoReportViolation, setAlsoReportViolation] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const blockDurationNotice =
    durationType === "permanent"
      ? "تا لغو مسدودکردن، هیچ‌کدام پیام جدید نمی‌فرستید."
      : "تا پایان مدت، هیچ‌کدام پیام جدید نمی‌فرستید.";

  const handleSubmit = async (e) => {
    e.preventDefault();
    const violationReason = getViolationReasonById(reasonId);
    if (!violationReason) {
      setError("دلیل را انتخاب کنید.");
      return;
    }
    const durationPreset =
      durationType === "temporary"
        ? BLOCK_DURATION_PRESETS.find((p) => p.id === durationPresetId)
        : null;
    if (durationType === "temporary" && !durationPreset) {
      setError("مدت را انتخاب کنید.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const blockPayload = {
        blocked_remote_id: blockedRemoteId,
        reason_code: violationReason.blockCode,
        is_permanent: durationType === "permanent",
      };
      if (durationType === "temporary") {
        blockPayload.duration_days = durationPreset.days;
      }

      const requests = [blockUserApi(ticketId, blockPayload)];
      if (alsoReportViolation && canAlsoReport) {
        requests.push(
          reportMessage(
            buildReportMessagePayload({
              ticketId,
              message: reportMessageContext.message,
              previousMessage: reportMessageContext.previousMessage,
              nextMessage: reportMessageContext.nextMessage,
              reason: violationReason.reportCode,
            })
          )
        );
      }

      const results = await Promise.allSettled(requests);
      const blockResult = results[0];
      const reportResult = results[1];

      if (blockResult.status === "rejected") {
        throw blockResult.reason;
      }

      if (alsoReportViolation && reportResult?.status === "rejected") {
        onDone?.({
          block: blockResult.value,
          reportFailed: true,
          reportError: reportResult.reason,
        });
        return;
      }

      onDone?.({
        block: blockResult.value,
        report: reportResult?.status === "fulfilled" ? reportResult.value : null,
      });
    } catch (err) {
      setError(toUserMessage(err?.message, "مسدود کردن انجام نشد."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppSheetModal
      open={open}
      onClose={onClose}
      className="violation-sheet"
      header={
        <ViolationModalHeader
          tone="block"
          remoteId={blockedRemoteId}
          fullName={name}
          title="مسدود کردن"
          subtitle="در همه گفتگوهای مشترک"
          onClose={onClose}
        />
      }
      footer={
        <ViolationModalActions
          onCancel={onClose}
          cancelLabel="انصراف"
          submitLabel={
            alsoReportViolation && canAlsoReport ? "مسدود و گزارش" : "مسدود کردن"
          }
          submitting={saving}
          submitType="submit"
          formId="block-user-form"
        />
      }
    >
      <form id="block-user-form" className="violation-sheet__form" onSubmit={handleSubmit}>
        <section className="asm-card">
          <p className="asm-card__hint">{blockDurationNotice}</p>
          <ViolationReasonList
            name="block-reason"
            valueKey="id"
            value={reasonId}
            onChange={(value) => {
              setReasonId(value);
              if (error) setError("");
            }}
            disabled={saving}
            label="دلیل"
          />
        </section>

        <section className="asm-card">
          <ViolationDurationPicker
            durationType={durationType}
            setDurationType={setDurationType}
            durationPresetId={durationPresetId}
            setDurationPresetId={setDurationPresetId}
            disabled={saving}
          />
        </section>

        {canAlsoReport && (
          <section className="asm-card">
            <ViolationCompanionAction
              variant="report"
              enabled={alsoReportViolation}
              onEnabledChange={setAlsoReportViolation}
              disabled={saving}
              messagePreview={reportPreview}
            />
          </section>
        )}

        {error && (
          <p className="asm-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </AppSheetModal>
  );
}
