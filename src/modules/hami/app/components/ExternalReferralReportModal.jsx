import { useEffect, useState } from "react";
import { reportExternalReferral } from "../api/externalReferral";
import { showSuccessToast, showErrorToast } from "../utils/notifications";
import "./ExternalReferralNotice.css";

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
      showSuccessToast("گزارش شما ثبت شد.");
      onClose();
    } catch (e) {
      showErrorToast(e?.message || "خطا در ثبت گزارش");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ext-ref-modal" role="dialog" aria-modal="true" aria-label="گزارش پیام" dir="rtl">
      <div className="ext-ref-modal__card">
        <h3>گزارش یک پیام</h3>
        <p>پرداخت و تماس بیرون از حامی، از پیگیری و پشتیبانی ما خارج است. اگر پزشک شما را به این کار دعوت کرده، به ما بگویید.</p>
        {candidates.length === 0 ? (
          <p>پیامی از پزشک برای گزارش نیست.</p>
        ) : (
          <>
            <fieldset>
              <legend>کدام پیام؟</legend>
              {candidates.map((m) => (
                <label key={m.id} className="ext-ref-modal__opt">
                  <input type="radio" name="ext-ref-msg" checked={messageId === m.id} onChange={() => setMessageId(m.id)} />
                  <span>{flat(m.body ?? m.content).slice(0, 90)}</span>
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>چه شده؟</legend>
              {REASONS.map((r) => (
                <label key={r.id} className="ext-ref-modal__opt">
                  <input type="radio" name="ext-ref-reason" checked={reason === r.id} onChange={() => setReason(r.id)} />
                  <span>{r.label}</span>
                </label>
              ))}
            </fieldset>
          </>
        )}
        <div className="ext-ref-modal__actions">
          <button type="button" className="ext-ref-modal__primary" disabled={busy || !messageId} onClick={submit}>
            {busy ? "در حال ارسال..." : "ارسال گزارش"}
          </button>
          <button type="button" onClick={onClose}>انصراف</button>
        </div>
        <small>گزارش شما فقط به پشتیبانی می‌رسد و پزشک آن را نمی‌بیند.</small>
      </div>
    </div>
  );
}
