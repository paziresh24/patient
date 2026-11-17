/**
 * The two actions the support site offers the owner of an open request, above the message bar:
 * «تغییر پشتیبان» (asks for another agent, with the reason) and «مشکلم حل شد» (closes the request, after
 * which the satisfaction card of the closed request appears).
 */
import { useState } from "react";
import classNames from "@/common/utils/classNames";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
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
  "pointer-events-auto flex w-full min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border-0 px-3.5 py-[9px] text-[13px] font-semibold leading-[1.2] transition disabled:cursor-not-allowed disabled:opacity-75";
const ICON_BOX = "inline-flex size-5 shrink-0 items-center justify-center rounded-md";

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
    if (!text) {
      showErrorToast("لطفاً دلیل نارضایتی را وارد کنید.");
      return;
    }
    if (sending) return;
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
      if (res.ok) showSuccessToast(message);
      else showErrorToast(message);
      setSheetOpen(false);
      setReason("");
      onChanged?.();
    } catch {
      showErrorToast("خطا در ارسال درخواست تغییر پشتیبان.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {/* the support site's bar: a frosted strip under the header, the two actions side by side */}
      <div
        className="pointer-events-none absolute inset-x-5 top-[calc(var(--top-overlay-height,72px)+4px)] z-[6] flex items-center gap-2 rounded-[14px] border border-white/45 bg-white/35 p-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.14),inset_0_1px_0_rgba(255,255,255,0.5)] backdrop-blur-md"
        role="group"
        aria-label="اقدام‌های درخواست"
      >
        {canChangeAssignee && (
          <button type="button" onClick={() => setSheetOpen(true)} className={classNames(BTN, "bg-[rgba(56,97,251,0.12)] text-[#3861fb] active:bg-[rgba(56,97,251,0.2)]")}>
            <span className={classNames(ICON_BOX, "bg-[rgba(56,97,251,0.16)]")} aria-hidden="true">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="17 1 21 5 17 9" />
                <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                <polyline points="7 23 3 19 7 15" />
                <path d="M21 13v2a4 4 0 0 1-4 4H3" />
              </svg>
            </span>
            <span>تغییر پشتیبان</span>
          </button>
        )}
        <button type="button" onClick={resolve} disabled={closing} className={classNames(BTN, "bg-[#3861fb] text-white active:bg-[#2f54de]")}>
          {closing ? (
            "در حال بستن..."
          ) : (
            <>
              <span className={classNames(ICON_BOX, "bg-white/20")} aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 6L9 17l-5-5" />
                </svg>
              </span>
              <span>مشکلم حل شد</span>
            </>
          )}
        </button>
      </div>
      <Modal isOpen={sheetOpen} onClose={() => !sending && setSheetOpen(false)} name="support-change-assignee" title="تغییر پشتیبان">
        <p className="m-0 mb-3 text-sm leading-7 text-slate-700">
          در صورتی که از پشتیبانی دریافت‌شده از «{ticket?.assignee?.full_name || "پشتیبان"}» راضی نیستید، می‌توانید درخواست تغییر پشتیبان ثبت کنید.
        </p>
        <div className="mb-3 flex items-start gap-2.5 rounded-2xl bg-amber-50 px-3 py-2.5 text-amber-800">
          <svg className="mt-0.5 size-5 shrink-0 text-amber-600" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 9v4M12 17h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          <span className="text-[13px] leading-6">این اقدام ممکن است باعث طولانی‌تر شدن روند پیگیری مسئله شود.</span>
        </div>
        <label htmlFor="support-change-assignee-reason" className="mb-1.5 block text-[13px] font-semibold text-slate-700">
          دلیل نارضایتی
        </label>
        <textarea
          id="support-change-assignee-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={4}
          maxLength={1000}
          placeholder="لطفاً دلیل نارضایتی خود را کوتاه و واضح بنویسید..."
          className="box-border w-full resize-none rounded-2xl border border-slate-200 bg-white p-3 text-[14px] leading-7 text-slate-900 outline-none placeholder:text-slate-400 focus:border-primary"
        />
        <div className="mt-4 flex gap-3">
          <Button className="flex-1" onClick={submitChange} loading={sending} disabled={sending}>
            ثبت درخواست
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => setSheetOpen(false)} disabled={sending}>
            انصراف
          </Button>
        </div>
      </Modal>
    </>
  );
}
