/**
 * تماس در گفتگو، مثل تلگرام (آزمایشی ?beta=p24sender): حبابی سمتِ کسی که زنگ زده،
 * با نوع تماس از دید همین کاربر، ساعت و مدت، و دکمه‌ی تماس دوباره.
 * تا اطلاعات تماس نرسیده، همان پیام سامانه‌ی معمولی (fallback) نشان داده می‌شود.
 */

import { callLabel, useTicketCall } from "./useTicketCall";
import { formatCallDuration } from "./format";
import PhoneIcon from "@/common/components/icons/phone";

function CallArrowIcon({ out, ...rest }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={out ? "M7 17L17 7M9 7h8v8" : "M17 7L7 17M15 17H7V9"} />
    </svg>
  );
}

function sameId(a, b) {
  return a != null && b != null && String(a) === String(b);
}

/** دکمه‌ی تماس هدر را می‌زند تا همان بررسی اجازه و انتخاب صوتی/تصویری اجرا شود */
function callAgain() {
  const btn = document.querySelector(".chat-header__btn--voice-call");
  if (btn) btn.click();
}

export default function VoiceCallBubble({ message, ticketId, viewerRemoteId, time, fallback = null }) {
  const call = useTicketCall(ticketId ?? message.ticket_id, message.id);
  // تا بارگذاری تمام نشده چیزی نشان نده، وگرنه پیام ساده اول دیده می‌شود و بعد به حباب تبدیل می‌شود
  if (call === undefined) return null;
  if (!call || viewerRemoteId == null) return fallback;

  const out = sameId(call.callerUserId, viewerRemoteId);
  const connected = call.status === "ended" || call.status === "accepted";
  const canCallAgain = typeof document !== "undefined" && !!document.querySelector(".chat-header__btn--voice-call");

  return (
    <div
      className={`message-item ${out ? "message-item--owner" : "message-item--other"} message-item--call`}
      data-message-id={message.id ?? message._messageKey}
    >
      <div className="message-item__bubble vc-bubble [.message-item--call_&]:flex [.message-item--call_&]:min-w-[180px] [.message-item--call_&]:items-center [.message-item--call_&]:gap-3">
        <div className="vc-bubble__text flex min-w-0 flex-1 flex-col">
          <span className="vc-bubble__title text-sm font-semibold">
            {call.kind === "video" ? callLabel(call.status, out).replace("تماس", "تماس تصویری") : callLabel(call.status, out)}
          </span>
          <span className="vc-bubble__meta inline-flex items-center gap-1 text-xs opacity-75">
            <CallArrowIcon
              className={`vc-bubble__arrow vc-bubble__arrow--${connected ? "ok" : "fail"} h-3.5 w-3.5 ${connected ? "text-green-600" : "text-red-600"}`}
              out={out}
            />
            {time}
            {connected && call.durationSec > 0 ? ` · ${formatCallDuration(call.durationSec)}` : null}
          </span>
        </div>
        {canCallAgain && (
          <button type="button" className="vc-bubble__again flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-slate-100 text-slate-700 active:bg-slate-200" onClick={callAgain} aria-label="تماس دوباره" title="تماس دوباره">
            <PhoneIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
