/**
 * تماس در گفت‌وگو، مثل تلگرام (آزمایشی ?beta=p24sender): حبابی سمتِ کسی که زنگ زده،
 * با نوع تماس از دید همین کاربر، ساعت و مدت، و دکمه‌ی تماس دوباره.
 * تا اطلاعات تماس نرسیده، همان پیام سامانه‌ی معمولی (fallback) نشان داده می‌شود.
 */

import { callLabel, useTicketCall } from "./useTicketCall";
import { formatCallDuration } from "./format";
import { readCachedVoiceCallEligibility, ticketVoiceCallsConfirmed } from "../api/voiceCall";

function CallArrowIcon({ out, ...rest }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={out ? "M7 17L17 7M9 7h8v8" : "M17 7L7 17M15 17H7V9"} />
    </svg>
  );
}

/** Telegram draws the call-again phone filled */
function FilledPhoneIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2Z" />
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

export default function VoiceCallBubble({ message, ticketId, viewerRemoteId, time, fallback = null, isGrouped = false, hasNextInGroup = false }) {
  const call = useTicketCall(ticketId ?? message.ticket_id, message.id);
  // Still loading (a call newer than the saved list), or the request failed: hold the bubble's height
  // so nothing moves when it arrives. The row only collapses after the server said there is no such call.
  if (call === undefined || (call === null && !ticketVoiceCallsConfirmed(ticketId ?? message.ticket_id)))
    return <div aria-hidden="true" className={`message-item message-item--call ${isGrouped ? "mt-1.5" : "mt-2"} h-14 w-full`} data-message-id={message.id ?? message._messageKey} />;
  if (!call || viewerRemoteId == null) return fallback;

  const out = sameId(call.callerUserId, viewerRemoteId);
  const connected = call.status === "ended" || call.status === "accepted";
  // the header button may not be in the page yet on the first frame: the device's last answer
  // decides then (the header shows its button whenever there is an answer, even «not now»)
  const canCallAgain =
    typeof document !== "undefined" &&
    (!!document.querySelector(".chat-header__btn--voice-call") || !!readCachedVoiceCallEligibility(ticketId ?? message.ticket_id));

  return (
    <div
      className={`message-item ${out ? "message-item--owner" : "message-item--other"} message-item--call ${isGrouped ? "mt-1.5" : "mt-2"} flex w-full px-[11px] ${out ? "justify-start" : "justify-end"}`}
      data-message-id={message.id ?? message._messageKey}
    >
      {/* Telegram: 17px corners, 6px on the caller side inside a group; only the last one has the tail */}
      <div
        className={[
          "message-item__bubble vc-bubble relative flex min-w-[256px] max-w-[calc(100%-36px)] items-center gap-3 rounded-[17px] py-2 pe-2 ps-[11px] text-slate-900 shadow-[0_0.5px_1px_rgba(0,0,0,0.24)]",
          out ? "bg-[#dbeafe]" : "bg-white",
          isGrouped && (out ? "rounded-ss-[6px]" : "rounded-se-[6px]"),
          hasNextInGroup
            ? out ? "rounded-es-[6px]" : "rounded-ee-[6px]"
            : out ? "tg-tail tg-tail--out rounded-es-none" : "tg-tail tg-tail--in rounded-ee-none",
        ].filter(Boolean).join(" ")}
      >
        <div className="vc-bubble__text flex min-w-0 flex-1 flex-col">
          <span className="vc-bubble__title text-[14px] font-medium leading-[18.75px]">
            {call.kind === "video" ? callLabel(call.status, out).replace("تماس", "تماس تصویری") : callLabel(call.status, out)}
          </span>
          <span className="vc-bubble__meta mt-1 inline-flex items-center gap-1 text-[12px] leading-4 text-slate-500">
            <CallArrowIcon
              className={`vc-bubble__arrow vc-bubble__arrow--${connected ? "ok" : "fail"} h-3.5 w-3.5 ${connected ? "text-green-600" : "text-red-600"}`}
              out={out}
            />
            {time}
            {connected && call.durationSec > 0 ? ` · ${formatCallDuration(call.durationSec)}` : null}
          </span>
        </div>
        {/* calls back through the header button, so only offered when that button exists. Its place is
            kept from the first frame: the header button comes after a server check, and adding the
            icon then moved the bubble's text */}
        {canCallAgain ? (
          <button type="button" className="vc-bubble__again flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-primary active:bg-black/[0.06]" onClick={callAgain} aria-label="تماس دوباره" title="تماس دوباره">
            <FilledPhoneIcon className="h-6 w-6" />
          </button>
        ) : (
          <span className="size-10 shrink-0" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
