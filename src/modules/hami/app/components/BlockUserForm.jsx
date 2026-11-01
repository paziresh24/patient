import { useState } from "react";
import { Ban, Clock } from "lucide-react";
import { SettingsRadio, SettingsRow, SettingsSection } from "@/common/components/settings/settingsList";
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

export function ViolationDurationPicker({
  durationType,
  setDurationType,
  durationPresetId,
  setDurationPresetId,
  disabled,
}) {
  return (
    <>
      <SettingsSection title="مدت مسدود کردن" dividers={false}>
        <div role="radiogroup" aria-label="مدت مسدود کردن">
          <SettingsRow
            icon={Clock}
            iconColor="bg-blue-500"
            title="موقت"
            subtitle="بعد از مدت انتخابی برداشته می‌شود"
            onClick={disabled ? undefined : () => setDurationType("temporary")}
            end={<SettingsRadio checked={durationType === "temporary"} />}
          />
          <SettingsRow
            icon={Ban}
            iconColor="bg-red-500"
            title="دائمی"
            subtitle="تا وقتی خودتان لغو کنید"
            onClick={disabled ? undefined : () => setDurationType("permanent")}
            end={<SettingsRadio checked={durationType === "permanent"} />}
          />
        </div>
      </SettingsSection>
      {durationType === "temporary" && (
        <SettingsSection title="چه مدت؟" dividers={false}>
          <div role="radiogroup" aria-label="چه مدت؟">
            {BLOCK_DURATION_PRESETS.map((preset) => (
              <SettingsRow
                key={preset.id}
                title={preset.label}
                onClick={disabled ? undefined : () => setDurationPresetId(preset.id)}
                end={<SettingsRadio checked={durationPresetId === preset.id} />}
              />
            ))}
          </div>
        </SettingsSection>
      )}
    </>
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
      grouped
      header={
        <ViolationModalHeader
          tone="block"
          remoteId={blockedRemoteId}
          fullName={name}
          title="مسدود کردن"
          subtitle="در همه گفت‌وگوهای مشترک"
          onClose={onClose}
        />
      }
      footer={
        <ViolationModalActions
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
        <ViolationReasonList
          valueKey="id"
          value={reasonId}
          onChange={(value) => {
            setReasonId(value);
            if (error) setError("");
          }}
          disabled={saving}
          label="دلیل"
          footer={blockDurationNotice}
        />

        <ViolationDurationPicker
          durationType={durationType}
          setDurationType={setDurationType}
          durationPresetId={durationPresetId}
          setDurationPresetId={setDurationPresetId}
          disabled={saving}
        />

        {canAlsoReport && (
          <ViolationCompanionAction
            variant="report"
            enabled={alsoReportViolation}
            onEnabledChange={setAlsoReportViolation}
            disabled={saving}
            messagePreview={reportPreview}
          />
        )}

        {error && (
          <p className="m-0 px-4 text-[13px] leading-5 text-red-500" role="alert">
            {error}
          </p>
        )}
      </form>
    </AppSheetModal>
  );
}
