/**
 * دکمه‌ی تماس در هدر گفت‌وگو.
 * اگر تماس اینترنتی هست، اول انتخاب‌گر باز می‌شود (صوتی، تصویری و اگر بود تماس امن).
 * دکمه وقتی دیده می‌شود که دست‌کم یکی از دو راه (تماس اینترنتی یا تماس امن) باشد.
 */

import { useEffect, useRef, useState } from "react";
import Router from "next/router";
import { getVoiceCallEligibility, readCachedVoiceCallEligibility, voiceCallReasonText } from "../api/voiceCall";
import { showWarningToast } from "../utils/notifications";
import { openSafeCall, useSafeCallAvailable, useVoiceCall } from "./voiceCallContext";
import VoiceCallChooser from "./VoiceCallChooser";
import PhoneIcon from "@/common/components/icons/phone";

// این دلیل‌ها یعنی تماس امن هم مثل تماس داخل‌برنامه‌ای نباید کار کند
const SAFE_CALL_BLOCKING_REASONS = new Set(["ticket_closed", "outside_working_hours", "on_vacation"]);

export default function VoiceCallButton({ ticketId, peerName, viewerIsPatient, isClosed }) {
  const voiceCall = useVoiceCall();
  const safeCall = useSafeCallAvailable(ticketId);
  // the device's last answer first (no button popping in a moment later), then the server's
  const readResult = () => {
    const cached = readCachedVoiceCallEligibility(ticketId);
    return { ticketId, eligibility: cached ?? null, known: cached !== undefined };
  };
  const [result, setResult] = useState(readResult);
  const [chooserOpen, setChooserOpen] = useState(false);

  useEffect(() => {
    if (!ticketId || !voiceCall) return undefined;
    let cancelled = false;
    setResult((prev) => (prev.ticketId === ticketId ? prev : readResult()));
    getVoiceCallEligibility(ticketId).then((eligibility) => {
      if (!cancelled) setResult({ ticketId, eligibility, known: true });
    });
    return () => {
      cancelled = true;
    };
    // بعد از هر تماس دوباره بپرس، چون ممکن است مجاز بودن عوض شده باشد
  }, [ticketId, voiceCall, voiceCall?.busy]);

  // اعلان «تماس از دست رفته» دکمهٔ «تماس برگردان» دارد: گفت‌وگو با ?callback=1 باز می‌شود و همین‌جا تماس می‌گیرد
  const callbackDone = useRef(false);
  useEffect(() => {
    if (callbackDone.current || !voiceCall || result.ticketId !== ticketId || !result.eligibility) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("callback") !== "1") return;
    callbackDone.current = true;
    params.delete("callback");
    const rest = params.toString();
    // through Next, so its history entry keeps the router state Back needs
    Router.replace(window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash, undefined, { shallow: true, scroll: false });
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

  // null یعنی تماس اینترنتی برای این گفت‌وگو نیست
  const eligibility = voiceCall && result.ticketId === ticketId ? result.eligibility : null;
  if (!eligibility && !safeCall) {
    // not asked yet on this device: its place is kept, so the actions pill doesn't grow under the name
    const pending = !!voiceCall && !(result.ticketId === ticketId && result.known);
    return pending ? <span className="size-10 shrink-0" aria-hidden="true" /> : null;
  }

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
        className="chat-header__btn chat-header__btn--voice-call flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-700 active:bg-black/[0.06] aria-disabled:opacity-45 [&_svg]:h-6 [&_svg]:w-6"
        aria-disabled={disabled}
        aria-haspopup="dialog"
        aria-label={label}
        title={(!safeCallAllowed && reason) || "تماس"}
        onClick={onClick}
      >
        <PhoneIcon className="h-5 w-5" aria-hidden />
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
