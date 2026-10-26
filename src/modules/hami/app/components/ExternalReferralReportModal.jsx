import { useEffect, useState } from "react";
import { reportExternalReferral } from "../api/externalReferral";
import toast from "react-hot-toast";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import { toUserMessage } from "../utils/userMessage";

const REASONS = [
  { id: "payment", label: "درخواست پرداخت بیرون از حامی" },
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
    <Modal name="report-message" isOpen onClose={onClose} title="گزارش یک پیام">
      <div dir="rtl" role="dialog" aria-modal="true" aria-label="گزارش پیام" className="text-slate-800">
        <p className="m-0 mb-2 text-sm leading-[1.9]">پرداخت و تماس بیرون از حامی، از پیگیری و پشتیبانی ما خارج است. اگر پزشک شما را به این کار دعوت کرده، به ما بگویید.</p>
        {candidates.length === 0 ? (
          <p className="text-sm leading-[1.9]">پیامی از پزشک برای گزارش نیست.</p>
        ) : (
          <>
            <fieldset className="m-0 my-3 border-0 p-0">
              <legend className="mb-1 text-sm font-medium text-primary">کدام پیام؟</legend>
              {candidates.map((m) => (
                <label key={m.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="radio" name="ext-ref-msg" checked={messageId === m.id} onChange={() => setMessageId(m.id)} />
                  <span>{flat(m.body ?? m.content).slice(0, 90)}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className="m-0 my-3 border-0 p-0">
              <legend className="mb-1 text-sm font-medium text-primary">چه شده؟</legend>
              {REASONS.map((r) => (
                <label key={r.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="radio" name="ext-ref-reason" checked={reason === r.id} onChange={() => setReason(r.id)} />
                  <span>{r.label}</span>
                </label>
              ))}
            </fieldset>
          </>
        )}
        <div className="mb-2 mt-4 flex gap-2">
          <Button type="button" size="sm" loading={busy} disabled={busy || !messageId} onClick={submit}>
            ارسال گزارش
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>انصراف</Button>
        </div>
        <small className="text-xs leading-[1.9] text-slate-500">گزارش شما فقط به پشتیبانی می‌رسد و پزشک آن را نمی‌بیند.</small>
      </div>
    </Modal>
  );
}
