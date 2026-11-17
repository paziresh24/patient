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
      {sheetOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-3" onClick={() => !sending && setSheetOpen(false)} role="dialog" aria-modal="true" aria-label="تغییر پشتیبان">
          <div className="w-full max-w-[440px] rounded-[14px] bg-white p-2 shadow-[0_18px_42px_rgba(0,0,0,0.25)]" onClick={(e) => e.stopPropagation()} dir="rtl">
            <div className="mb-1.5 border-b border-slate-400/25 pb-1.5">
              <h3 className="m-0 text-[14px] font-bold leading-[1.4] text-[#111827]">تغییر پشتیبان</h3>
            </div>
            <div className="mb-1.5 text-[13px] leading-[1.8] text-[#1f2937]">
              در صورتی که از پشتیبانی دریافت شده از «{ticket?.assignee?.full_name || "پشتیبان"}» راضی نیستید، می‌توانید درخواست تغییر پشتیبان ثبت کنید.
            </div>
            <div className="flex items-start gap-2 rounded-xl border border-[rgba(245,158,11,0.28)] bg-[rgba(245,158,11,0.12)] px-2 py-[7px]">
              <div className="shrink-0 leading-none text-[#b45309]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 9V13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  <path d="M12 17H12.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" stroke="currentColor" strokeWidth="1.8" fill="none" />
                </svg>
              </div>
              <div className="text-[12px] leading-[1.8] text-[#92400e]">این اقدام ممکن است باعث طولانی‌تر شدن روند پیگیری مسئله شود.</div>
            </div>
            <div className="mt-2">
              <label htmlFor="support-change-assignee-reason" className="mb-1.5 block text-[12px] font-bold text-[#374151]">
                دلیل نارضایتی
              </label>
              <textarea
                id="support-change-assignee-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="لطفاً دلیل نارضایتی خود را کوتاه و واضح بنویسید..."
                className="box-border max-h-[220px] min-h-[96px] w-full resize-y rounded-[10px] border border-[#d1d5db] bg-white px-2.5 py-2 text-[13px] leading-[1.8] text-[#111827] outline-none focus:border-[#3861fb] focus:shadow-[0_0_0_3px_rgba(56,97,251,0.14)]"
              />
            </div>
            <div className="mt-4 flex justify-center gap-2 pb-1">
              <button type="button" onClick={() => setSheetOpen(false)} disabled={sending} className="min-w-[92px] cursor-pointer rounded-[4px] border-0 bg-[#6e7881] px-[1.1em] py-[0.625em] text-[1em] text-white">
                انصراف
              </button>
              <button type="button" onClick={submitChange} disabled={sending} className="min-w-[128px] cursor-pointer rounded-[4px] border-0 bg-[#3861fb] px-[1.1em] py-[0.625em] text-[1em] text-white disabled:opacity-60">
                {sending ? "در حال ارسال…" : "ثبت درخواست"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
