import { useEffect, useState } from "react";
import { reportExternalReferral } from "../api/externalReferral";
import toast from "react-hot-toast";
import classNames from "@/common/utils/classNames";
import { toUserMessage } from "../utils/userMessage";

const REASONS = [
  { id: "payment", label: "درخواست پرداخت بیرون از حامی" },
  { id: "contact", label: "درخواست تماس یا پیام‌رسان بیرونی" },
  { id: "other", label: "دلیل دیگر" },
];

const flat = (v) => String(v ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

const btn = "min-h-11 cursor-pointer rounded-[10px] border border-slate-300 bg-transparent px-5 text-inherit disabled:cursor-default disabled:opacity-50";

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
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-[rgba(20,24,33,0.45)]" role="dialog" aria-modal="true" aria-label="گزارش پیام" dir="rtl">
      <div className="box-border max-h-[90dvh] w-[min(480px,100%)] overflow-y-auto rounded-t-[20px] bg-white px-4 pb-6 pt-5 text-slate-800">
        <h3 className="m-0 mb-2">گزارش یک پیام</h3>
        <p className="text-sm leading-[1.9]">پرداخت و تماس بیرون از حامی، از پیگیری و پشتیبانی ما خارج است. اگر پزشک شما را به این کار دعوت کرده، به ما بگویید.</p>
        {candidates.length === 0 ? (
          <p className="text-sm leading-[1.9]">پیامی از پزشک برای گزارش نیست.</p>
        ) : (
          <>
            <fieldset className="m-0 my-3 border-0 p-0">
              <legend className="mb-1 font-bold">کدام پیام؟</legend>
              {candidates.map((m) => (
                <label key={m.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="radio" name="ext-ref-msg" checked={messageId === m.id} onChange={() => setMessageId(m.id)} />
                  <span>{flat(m.body ?? m.content).slice(0, 90)}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className="m-0 my-3 border-0 p-0">
              <legend className="mb-1 font-bold">چه شده؟</legend>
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
          <button type="button" className={classNames(btn, "border-blue-600 bg-blue-600 font-bold text-white")} disabled={busy || !messageId} onClick={submit}>
            {busy ? "در حال ارسال..." : "ارسال گزارش"}
          </button>
          <button type="button" className={btn} onClick={onClose}>انصراف</button>
        </div>
        <small className="text-sm leading-[1.9]">گزارش شما فقط به پشتیبانی می‌رسد و پزشک آن را نمی‌بیند.</small>
      </div>
    </div>
  );
}
