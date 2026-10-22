import { useState } from "react";
import classNames from "@/common/utils/classNames";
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
import { toUserMessage } from "../utils/userMessage";

const CARD = "flex flex-col gap-2.5 rounded-[14px] border border-black/[0.08] bg-slate-50 p-3";

const OPTION =
  "flex min-h-11 w-full cursor-pointer items-center gap-[0.45rem] rounded-[10px] border-[1.5px] px-[0.55rem] py-[0.45rem] text-start transition-colors enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55";
const PRESET =
  "min-h-9 cursor-pointer rounded-[10px] border-[1.5px] px-[0.35rem] py-[0.4rem] text-xs font-semibold leading-[1.3] transition [font-family:inherit] enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55";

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
    <div className="flex flex-col gap-2">
      <span className="mb-0.5 text-xs font-bold text-slate-500">مدت مسدود کردن</span>
      <div className="grid grid-cols-2 gap-2 rounded-[14px] border border-black/[0.08] bg-slate-50 p-[0.35rem]" role="radiogroup" aria-label="مدت مسدود کردن">
        <button
          type="button"
          role="radio"
          aria-checked={durationType === "temporary"}
          className={classNames(OPTION, durationType === "temporary" ? "border-primary/[0.28] bg-white text-slate-900 shadow-[0_4px_14px_rgba(56,97,251,0.1)]" : "border-transparent bg-transparent text-slate-500 hover:enabled:bg-white/55 hover:enabled:text-slate-900")}
          onClick={() => setDurationType("temporary")}
          disabled={disabled}
        >
          <span className={classNames("flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-primary transition-colors", durationType === "temporary" ? "bg-primary/[0.16]" : "bg-primary/10")}>
            <DurationIconTemporary />
          </span>
          <span className="flex min-w-0 flex-col gap-[0.1rem]">
            <span className="text-[0.8125rem] font-bold leading-[1.3]">موقت</span>
            <span className={classNames("text-[0.6875rem] leading-[1.35]", durationType === "temporary" ? "text-slate-500" : "text-slate-400")}>با مدت مشخص</span>
          </span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={durationType === "permanent"}
          className={classNames(OPTION, durationType === "permanent" ? "border-primary/[0.28] bg-white text-slate-900 shadow-[0_4px_14px_rgba(56,97,251,0.1)]" : "border-transparent bg-transparent text-slate-500 hover:enabled:bg-white/55 hover:enabled:text-slate-900")}
          onClick={() => setDurationType("permanent")}
          disabled={disabled}
        >
          <span className={classNames("flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-red-500 transition-colors", durationType === "permanent" ? "bg-red-500/[0.14]" : "bg-red-500/10")}>
            <DurationIconPermanent />
          </span>
          <span className="flex min-w-0 flex-col gap-[0.1rem]">
            <span className="text-[0.8125rem] font-bold leading-[1.3]">دائمی</span>
            <span className={classNames("text-[0.6875rem] leading-[1.35]", durationType === "permanent" ? "text-slate-500" : "text-slate-400")}>تا لغو توسط شما</span>
          </span>
        </button>
      </div>
      {durationType === "temporary" && (
        <div className="grid animate-doctor-content-in grid-cols-2 gap-[0.4rem] rounded-xl border border-primary/[0.14] bg-white/70 p-[0.35rem] min-[381px]:grid-cols-4" role="radiogroup" aria-label="مدت موقت">
          {BLOCK_DURATION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={durationPresetId === preset.id}
              className={classNames(PRESET, durationPresetId === preset.id ? "border-primary/35 bg-white text-primary shadow-[0_2px_10px_rgba(56,97,251,0.12)]" : "border-transparent bg-slate-50/90 text-slate-500 hover:enabled:bg-white hover:enabled:text-slate-900")}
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
      <form id="block-user-form" className="flex flex-col gap-3" onSubmit={handleSubmit}>
        <section className={CARD}>
          <p className="m-0 text-[0.76rem] leading-[1.45] text-slate-500">{blockDurationNotice}</p>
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

        <section className={CARD}>
          <ViolationDurationPicker
            durationType={durationType}
            setDurationType={setDurationType}
            durationPresetId={durationPresetId}
            setDurationPresetId={setDurationPresetId}
            disabled={saving}
          />
        </section>

        {canAlsoReport && (
          <section className={CARD}>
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
          <p className="m-0 rounded-xl border border-red-700/15 bg-red-50 px-3 py-2.5 text-[0.85rem] text-red-700" role="alert">
            {error}
          </p>
        )}
      </form>
    </AppSheetModal>
  );
}
