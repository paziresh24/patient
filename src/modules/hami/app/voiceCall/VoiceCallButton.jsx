/**
 * دکمه‌ی تماس در هدر گفتگو.
 * اگر تماس اینترنتی هست، اول انتخاب‌گر باز می‌شود (صوتی، تصویری و اگر بود تماس امن).
 * دکمه وقتی دیده می‌شود که دست‌کم یکی از دو راه (تماس اینترنتی یا تماس امن) باشد.
 */

import { useEffect, useRef, useState } from "react";
import { getVoiceCallEligibility, voiceCallReasonText } from "../api/voiceCall";
import { showWarningToast } from "../utils/notifications";
import { openSafeCall, useSafeCallAvailable, useVoiceCall } from "./voiceCallContext";
import VoiceCallChooser from "./VoiceCallChooser";
import "./voiceCall.css";

// این دلیل‌ها یعنی تماس امن هم مثل تماس داخل‌برنامه‌ای نباید کار کند
const SAFE_CALL_BLOCKING_REASONS = new Set(["ticket_closed", "outside_working_hours", "on_vacation"]);

export default function VoiceCallButton({ ticketId, peerName, viewerIsPatient, isClosed }) {
  const voiceCall = useVoiceCall();
  const safeCall = useSafeCallAvailable(ticketId);
  const [result, setResult] = useState({ ticketId: null, eligibility: null });
  const [chooserOpen, setChooserOpen] = useState(false);

  useEffect(() => {
    if (!ticketId || !voiceCall) return undefined;
    let cancelled = false;
    getVoiceCallEligibility(ticketId).then((eligibility) => {
      if (!cancelled) setResult({ ticketId, eligibility });
    });
    return () => {
      cancelled = true;
    };
    // بعد از هر تماس دوباره بپرس، چون ممکن است مجاز بودن عوض شده باشد
  }, [ticketId, voiceCall, voiceCall?.busy]);

  // اعلان «تماس از دست رفته» دکمهٔ «تماس برگردان» دارد: گفتگو با ?callback=1 باز می‌شود و همین‌جا تماس می‌گیرد
  const callbackDone = useRef(false);
  useEffect(() => {
    if (callbackDone.current || !voiceCall || result.ticketId !== ticketId || !result.eligibility) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("callback") !== "1") return;
    callbackDone.current = true;
    params.delete("callback");
    const rest = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
    if (!result.eligibility.allowed || isClosed || voiceCall.busy) {
      showWarningToast(result.eligibility.reasonText || voiceCallReasonText("ticket_closed"));
      return;
    }
    voiceCall.requestCall({
      ticketId,
      peerName,
      kind: "voice",
      viewerIsPatient: result.eligibility.role ? result.eligibility.role === "patient" : viewerIsPatient,
    });
  }, [result, ticketId, voiceCall, isClosed, peerName, viewerIsPatient]);

  // null یعنی تماس اینترنتی برای این گفتگو نیست
  const eligibility = voiceCall && result.ticketId === ticketId ? result.eligibility : null;
  if (!eligibility && !safeCall) return null;

  const blocked = !!isClosed || SAFE_CALL_BLOCKING_REASONS.has(eligibility?.reason);
  const blockedText = blocked ? eligibility?.reasonText || voiceCallReasonText("ticket_closed") : "";
  const safeCallAllowed = safeCall && !blocked;

  const reason = blockedText || (eligibility && !eligibility.allowed ? eligibility.reasonText : "");
  const busy = !!voiceCall?.busy;
  // بدون تماس امنِ فعال، فقط تماس اینترنتی می‌ماند و مجاز نبودنش یعنی دکمه غیرفعال
  const disabled = busy || (!safeCallAllowed && !eligibility?.allowed);

  const startInApp = (kind = "voice") => {
    setChooserOpen(false);
    voiceCall.requestCall({
      ticketId,
      peerName,
      kind,
      viewerIsPatient: eligibility.role ? eligibility.role === "patient" : viewerIsPatient,
    });
  };

  const onClick = () => {
    if (busy) return;
    if (safeCallAllowed && !eligibility) {
      // تماس اینترنتی نیست، فقط یک راه می‌ماند
      openSafeCall(ticketId);
      return;
    }
    if (!safeCallAllowed && !eligibility?.allowed) {
      showWarningToast(reason);
      return;
    }
    setChooserOpen(true);
  };

  const label = !safeCallAllowed && reason ? `تماس، ${reason}` : "تماس";

  return (
    <>
      <button
        type="button"
        className="chat-header__btn chat-header__btn--voice-call"
        aria-disabled={disabled}
        aria-haspopup="dialog"
        aria-label={label}
        title={(!safeCallAllowed && reason) || "تماس"}
        onClick={onClick}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
        </svg>
      </button>
      {chooserOpen && (
        <VoiceCallChooser
          inApp={eligibility}
          onInApp={startInApp}
          safe={safeCall ? { allowed: safeCallAllowed, reasonText: blockedText } : null}
          onSafe={() => {
            setChooserOpen(false);
            openSafeCall(ticketId);
          }}
          onClose={() => setChooserOpen(false)}
        />
      )}
    </>
  );
}
