/**
 * The two actions the support site offers the owner of an open request, above the message bar:
 * «تغییر پشتیبان» (asks for another agent, with the reason) and «مشکلم حل شد» (closes the request, after
 * which the satisfaction card of the closed request appears).
 */
import { useState } from "react";
import classNames from "@/common/utils/classNames";
import { getApiUrl } from "../api/client";
import { showErrorToast, showSuccessToast } from "../utils/notifications";

// Must stay aligned with the support site / support-backend: queues with one fixed agent cannot be changed
const CHANGE_ASSIGNEE_DISABLED_CATEGORY_IDS = new Set([14, 20, 10, 43]);
const CHANGE_ASSIGNEE_URL = "https://apigw.paziresh24.com/v1/hami/change-assignee";

/** Does the owner of this request have actions to take? An open request of theirs. */
export function shouldShowSupportActions(ticket) {
  return !!ticket && ticket.view_reason === "owner" && ticket.ticket_status !== 5;
}

export function shouldShowChangeAssignee(ticket) {
  if (!ticket || ticket.ticket_status === 5 || ticket.view_reason !== "owner") return false;
  if (ticket.can_change_assignee === false) return false;
  if (ticket.can_change_assignee === true) return true;
  const categoryId = ticket.ticket_category?.id;
  return !(categoryId != null && CHANGE_ASSIGNEE_DISABLED_CATEGORY_IDS.has(Number(categoryId)));
}

const BTN =
  "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border-0 px-4 text-[13px] font-medium shadow-[0_1px_4px_rgba(0,0,0,0.15)] disabled:opacity-60";

export default function SupportActionBar({ ticket, onChanged }) {
  const [closing, setClosing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);

  const canChangeAssignee = shouldShowChangeAssignee(ticket);

  const resolve = async () => {
    if (closing) return;
    setClosing(true);
    try {
      const form = new FormData();
      form.append("status_id", "5");
      const res = await fetch(getApiUrl(`/tickets/${ticket.id}`), { method: "PUT", credentials: "include", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showErrorToast(data?.message || "بستن گفتگو با خطا مواجه شد.");
        return;
      }
      showSuccessToast("گفتگو با موفقیت بسته شد.");
      window.dispatchEvent(new CustomEvent("ticketsListRefresh"));
      onChanged?.();
    } catch {
      showErrorToast("ارتباط با سرور ممکن نیست.");
    } finally {
      setClosing(false);
    }
  };

  const submitChange = async () => {
    const text = reason.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const res = await fetch(CHANGE_ASSIGNEE_URL, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_id: Number(ticket.id), reason: text }),
      });
      const data = await res.json().catch(() => ({}));
      const message = data?.message || "درخواست شما ثبت شد.";
      if (res.ok) {
        showSuccessToast(message);
        setSheetOpen(false);
        setReason("");
        onChanged?.();
      } else {
        showErrorToast(message);
      }
    } catch {
      showErrorToast("خطا در ارسال درخواست تغییر پشتیبان.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <div className="flex items-center justify-center gap-2 px-3 pb-1" role="group" aria-label="اقدام‌های درخواست">
        {canChangeAssignee && (
          <button type="button" onClick={() => setSheetOpen(true)} className={classNames(BTN, "bg-white text-slate-700")}>
            تغییر پشتیبان
          </button>
        )}
        <button type="button" onClick={resolve} disabled={closing} className={classNames(BTN, "bg-primary text-white")}>
          {closing ? "در حال بستن…" : "مشکلم حل شد"}
        </button>
      </div>
      {sheetOpen && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40" onClick={() => !sending && setSheetOpen(false)} role="dialog" aria-modal="true" aria-label="تغییر پشتیبان">
          <div className="w-full max-w-lg rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()} dir="rtl">
            <h3 className="m-0 mb-2 text-[15px] font-semibold text-slate-900">تغییر پشتیبان</h3>
            <p className="m-0 mb-3 text-[13px] leading-6 text-slate-600">
              اگر از پشتیبانی «{ticket?.assignee?.full_name || "پشتیبان"}» راضی نیستید، می‌توانید درخواست تغییر پشتیبان ثبت کنید.
            </p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="دلیل نارضایتی را بنویسید"
              aria-label="دلیل نارضایتی"
              className="w-full resize-none rounded-xl border border-slate-200 p-3 text-[14px] leading-6 outline-none focus:border-primary"
            />
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={submitChange} disabled={!reason.trim() || sending} className="h-10 flex-1 cursor-pointer rounded-xl border-0 bg-primary text-[14px] font-medium text-white disabled:opacity-60">
                {sending ? "در حال ارسال…" : "ثبت درخواست"}
              </button>
              <button type="button" onClick={() => setSheetOpen(false)} disabled={sending} className="h-10 cursor-pointer rounded-xl border-0 bg-slate-100 px-4 text-[14px] text-slate-700">
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
