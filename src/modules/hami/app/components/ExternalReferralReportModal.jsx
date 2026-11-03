import { useEffect, useState } from "react";
import { reportExternalReferral } from "../api/externalReferral";
import { toast } from "../utils/notifications";
import { SettingsSection } from "@/common/components/settings/settingsList";
import { toUserMessage } from "../utils/userMessage";
import AppSheetModal from "./AppSheetModal";
import ViolationModalActions from "./ViolationModalActions";
import ViolationModalHeader from "./ViolationModalHeader";
import ViolationReasonList from "./ViolationReasonList";

const REASONS = [
  { id: "payment", label: "درخواست پرداخت بیرون از پذیرش۲۴" },
  { id: "contact", label: "درخواست تماس یا پیام‌رسان بیرونی" },
  { id: "other", label: "دلیل دیگر" },
];

const flat = (v) => String(v ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/** گزارش بیمار: یکی از آخرین پیام‌های پزشک را انتخاب می‌کند. گزارش فقط به پشتیبانی می‌رسد. */
export default function ExternalReferralReportModal({ ticket, messages, onClose }) {
  const assigneeId = ticket?.assignee?.remote_id;
  const candidates = (messages || [])
    .filter((m) => assigneeId != null && Number(m?.sender_remote_id ?? m?.user?.remote_id) === Number(assigneeId) && !m?.private && flat(m?.body ?? m?.content))
    .slice(-5)
    .reverse();
  const [messageId, setMessageId] = useState(candidates[0]?.id ?? null);
  const [reason, setReason] = useState("payment");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async () => {
    if (!messageId) return;
    setBusy(true);
    try {
      await reportExternalReferral({ ticketId: ticket.id, messageId, reason });
      toast.success("گزارش شما ثبت شد.");
      onClose();
    } catch (e) {
      toast.error(toUserMessage(e?.message || "خطا در ثبت گزارش"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppSheetModal
      open
      onClose={onClose}
      grouped
      header={<ViolationModalHeader title="گزارش یک پیام" subtitle="فقط به پشتیبانی می‌رسد و پزشک آن را نمی‌بیند" onClose={onClose} />}
      footer={candidates.length ? <ViolationModalActions submitLabel="ارسال گزارش" submitting={busy} onSubmit={submit} /> : null}
    >
      <div className="flex flex-col gap-3" aria-label="گزارش پیام">
        <p className="m-0 px-4 text-[13px] leading-[1.9] text-[#767c86]">
          پرداخت و تماس بیرون از پذیرش۲۴، از پیگیری و پشتیبانی ما خارج است. اگر پزشک شما را به این کار دعوت کرده، به ما بگویید.
        </p>
        {candidates.length === 0 ? (
          <SettingsSection>
            <p className="m-0 px-[18px] py-3 text-[15px] leading-6 text-[#222]">پیامی از پزشک برای گزارش نیست.</p>
          </SettingsSection>
        ) : (
          <>
            <ViolationReasonList
              label="کدام پیام؟"
              reasons={candidates.map((m) => ({ id: m.id, label: flat(m.body ?? m.content).slice(0, 90) }))}
              valueKey="id"
              value={messageId}
              onChange={setMessageId}
            />
            <ViolationReasonList label="چه شده؟" reasons={REASONS} valueKey="id" value={reason} onChange={setReason} />
          </>
        )}
      </div>
    </AppSheetModal>
  );
}
