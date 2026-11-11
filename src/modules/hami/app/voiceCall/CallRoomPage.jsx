import { toBrowserPath } from "../utils/hamiPaths";
/**
 * Page behind the app's «answer» button (/calls/room?call=ID&answer=1&ticket=T).
 * The call overlay lives in VoiceCallProvider, which picks ?call= up and answers; this page is the backdrop under it,
 * drawn with the same shell (gradient, name, avatar, status) as the ringing screen and the in-call screen, so
 * answering never flashes the chat and the three look like one screen.
 * When the call is over we stay on that same screen («تماس پایان یافت») and let the person choose: close it (back to
 * what they were doing) or open the chat. We never throw them into the chat on their own.
 */
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "../router";
import { useVoiceCall } from "./voiceCallContext";
import { chatPathAfterCall } from "./callRoom";
import CallScreenShell, { vcBtn } from "./CallScreenShell";

const NEVER_STARTED_MS = 10000;

function closeRoom() {
  // back to the screen the call was answered from; a page with no history cannot close itself in the app, so go home
  if (window.history.length > 1) {
    window.history.back();
    return;
  }
  window.close();
  window.setTimeout(() => window.location.replace(toBrowserPath("/chats")), 150);
}

// an ended-call screen left behind (the call finished while the person was somewhere else) must not greet them later
const STALE_ENDED_MS = 5000;

export default function CallRoomPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const voice = useVoiceCall();
  const phase = voice?.state?.phase || "idle";
  const ticketRef = useRef(new URLSearchParams(location.search).get("ticket"));
  const [seen, setSeen] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  if (phase !== "idle" && !seen) setSeen(true);

  // the static first-paint screen from index.html has done its job once React draws the same screen
  useEffect(() => {
    document.getElementById("call-boot")?.remove();
    document.documentElement.classList.remove("call-boot");
  }, []);

  const overRef = useRef(0);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && overRef.current && Date.now() - overRef.current > STALE_ENDED_MS) {
        window.location.replace(toBrowserPath("/chats"));
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const callTicket = voice?.state?.call?.ticketId ?? voice?.state?.ticketId;

  useEffect(() => {
    if (callTicket != null) ticketRef.current = callTicket;
  }, [phase, callTicket]);

  useEffect(() => {
    if (phase !== "idle" || seen) return undefined;
    const t = window.setTimeout(() => setTimedOut(true), NEVER_STARTED_MS);
    return () => window.clearTimeout(t);
  }, [phase, seen]);

  // a call was shown on this page and has finished → ended; nothing ever started → unavailable
  const over = phase !== "idle" ? null : seen ? "ended" : timedOut ? "unavailable" : null;
  useEffect(() => {
    overRef.current = over ? Date.now() : 0;
  }, [over]);

  // after the call the provider is idle again: the end screen keeps the last call's name, photo and kind
  const lastRef = useRef({});
  if (voice?.state?.peerName) lastRef.current.name = voice.state.peerName;
  if (voice?.state?.peerAvatar) lastRef.current.photo = voice.state.peerAvatar;
  if (voice?.state?.call?.kind || voice?.state?.kind) lastRef.current.kind = voice.state.call?.kind || voice.state.kind;
  const params = new URLSearchParams(location.search);
  const name = lastRef.current.name || params.get("name") || "تماس پذیرش۲۴";
  const photo = lastRef.current.photo || params.get("avatar") || "";
  // the kind is only known once the call has been read; until then the line stays neutral
  const callKind = lastRef.current.kind;
  const kindLine = callKind === "video" ? "تماس تصویری پذیرش۲۴" : callKind ? "تماس صوتی پذیرش۲۴" : "تماس پذیرش۲۴";

  return (
    <div dir="rtl">
      <CallScreenShell
        label="تماس"
        kind={kindLine}
        name={name}
        status={over === "ended" ? "تماس پایان یافت" : over === "unavailable" ? "این تماس دیگر در دسترس نیست" : "در حال اتصال…"}
        photo={photo}
      >
        {over && (
          <div className="relative z-[2] mb-6 flex w-full max-w-[360px] flex-col gap-2.5">
            <button type="button" className={vcBtn({ primary: true, onScreen: true })} onClick={() => navigate(chatPathAfterCall(ticketRef.current), { replace: true })}>
              رفتن به گفت‌وگو
            </button>
            <button type="button" className={vcBtn({ onScreen: true })} onClick={closeRoom}>
              بستن
            </button>
          </div>
        )}
      </CallScreenShell>
    </div>
  );
}
