/**
 * شبیه‌ساز دستیار هوشمند — از MessageList و استایل چت واقعی استفاده می‌کند.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  initPlaygroundSession,
  sendPlaygroundMessage,
} from "../api/smartIntake";
import { getAutoReplySettings } from "../api/autoReply";
import { showErrorToast } from "../utils/notifications";
import {
  buildDefaultPlaybook,
  normalizePlaybook,
} from "../utils/smartIntakePlaybook";
import { useCurrentUser } from "../context/CurrentUserContext";
import MessageList from "./MessageList";
import SmartIntakeTypingIndicator from "./SmartIntakeTypingIndicator";
import { toUserMessage } from "../utils/userMessage";

const AUTO_REPLY_SENDER_REMOTE_ID = 20144525;
const SIM_PATIENT_REMOTE_ID = -900001;

function mapTranscriptToChatMessages(transcript) {
  const list = Array.isArray(transcript) ? transcript : [];
  return list.map((msg, index) => {
    const isBot = msg.role === "bot";
    const createdAt =
      msg.created_at ||
      new Date(Date.now() - (list.length - index) * 1000).toISOString();
    if (isBot) {
      return {
        id: msg.id ?? `bot-${index}`,
        body: msg.content || "",
        sender_remote_id: AUTO_REPLY_SENDER_REMOTE_ID,
        auto_reply_kind: "smart_intake",
        created_at: createdAt,
        attachments: [],
        user: {
          remote_id: AUTO_REPLY_SENDER_REMOTE_ID,
          full_name: "دستیار هوشمند پزشک",
          name: "دستیار هوشمند پزشک",
        },
      };
    }
    return {
      id: msg.id ?? `user-${index}`,
      body: msg.content || "",
      sender_remote_id: SIM_PATIENT_REMOTE_ID,
      is_current_user_owner: true,
      created_at: createdAt,
      attachments: [],
      user: {
        remote_id: SIM_PATIENT_REMOTE_ID,
        full_name: "بیمار (شبیه‌ساز)",
        name: "بیمار",
      },
    };
  });
}

export default function SmartIntakePlaygroundPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { remoteId: doctorRemoteId, displayName: doctorDisplayName } =
    useCurrentUser() || {};
  const inputRef = useRef(null);
  const messageListRef = useRef(null);
  const listRef = useRef(null);

  const [playbook, setPlaybook] = useState(() =>
    normalizePlaybook(location.state?.playbook || buildDefaultPlaybook())
  );
  const [sessionId, setSessionId] = useState(null);
  const [transcript, setTranscript] = useState([]);
  const [status, setStatus] = useState("idle");
  const [input, setInput] = useState("");
  const [booting, setBooting] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const simTicket = useMemo(
    () => ({
      viewer_remote_id: SIM_PATIENT_REMOTE_ID,
      owner: {
        remote_id: SIM_PATIENT_REMOTE_ID,
        full_name: "بیمار (شبیه‌ساز)",
        name: "بیمار",
      },
      assignee: {
        remote_id: doctorRemoteId ?? 0,
        full_name: doctorDisplayName || "پزشک",
        name: doctorDisplayName || "پزشک",
      },
      title: "شبیه‌ساز دستیار هوشمند",
    }),
    [doctorRemoteId, doctorDisplayName]
  );

  const messages = useMemo(
    () => mapTranscriptToChatMessages(transcript),
    [transcript]
  );

  const applySessionPayload = useCallback((data) => {
    const session = data?.session;
    if (!session) return;
    setSessionId(session.session_id);
    setTranscript(Array.isArray(session.transcript) ? session.transcript : []);
    setStatus(session.status || "active");
  }, []);

  const startSession = useCallback(
    async (pb, existingId = null) => {
      setBooting(true);
      setError(null);
      try {
        const data = await initPlaygroundSession(pb, existingId);
        applySessionPayload(data);
      } catch (e) {
        if (e?.status === 403) {
          navigate("/chats", { replace: true });
          return;
        }
        setError(toUserMessage(e?.message, "خطا در شروع شبیه‌ساز"));
        showErrorToast(toUserMessage(e?.message, "خطا در شروع شبیه‌ساز"));
      } finally {
        setBooting(false);
      }
    },
    [applySessionPayload, navigate]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let pb = normalizePlaybook(location.state?.playbook);
      if (!location.state?.playbook) {
        try {
          const settings = await getAutoReplySettings();
          if (settings?.smart_intake_playbook) {
            pb = normalizePlaybook(settings.smart_intake_playbook);
          }
        } catch {
          // keep default
        }
      }
      if (cancelled) return;
      setPlaybook(pb);
      await startSession(pb);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list || booting) return;
    list.scrollTop = list.scrollHeight;
  }, [messages, sending, booting]);

  const handleReset = async () => {
    if (booting || sending) return;
    await startSession(playbook, sessionId);
  };

  const handleSend = async (e) => {
    e?.preventDefault?.();
    const text = input.trim();
    if (!text || !sessionId || sending || status !== "active") return;

    const optimisticId = `local-${Date.now()}`;
    setSending(true);
    setError(null);
    setInput("");
    setTranscript((prev) => [
      ...prev,
      {
        id: optimisticId,
        role: "user",
        content: text,
        created_at: new Date().toISOString(),
      },
    ]);

    try {
      const data = await sendPlaygroundMessage(sessionId, text);
      applySessionPayload(data);
      inputRef.current?.focus();
    } catch (err) {
      setTranscript((prev) => prev.filter((m) => m.id !== optimisticId));
      setInput(text);
      // Multi-pod / expired session: recreate playground and ask user to resend.
      if (err?.status === 404 || err?.code === "PLAYGROUND_SESSION_NOT_FOUND") {
        setError("جلسه منقضی شده بود؛ در حال شروع مجدد…");
        showErrorToast("جلسه منقضی شد؛ شبیه‌ساز دوباره شروع شد. لطفاً پیام را دوباره بفرستید.");
        await startSession(playbook);
      } else {
        showErrorToast(toUserMessage(err?.message, "خطا در ارسال پیام"));
      }
    } finally {
      setSending(false);
    }
  };

  const composeDisabled = booting || status !== "active";
  const canSend = !composeDisabled && !sending && !!input.trim();

  return (
    <div
      className="si-sim si-playground fixed inset-x-0 top-[var(--viewport-offset-top,0px)] z-[1] flex h-[var(--viewport-height,100dvh)] min-h-0 flex-col overflow-hidden bg-[#F2F2F2] text-[#222] min-[1081px]:relative min-[1081px]:top-auto min-[1081px]:h-full"
      dir="rtl"
    >
      <div className="relative z-[3] shrink-0">
        <header className="flex h-14 w-full items-center gap-1 px-1">
          <button
            type="button"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#222] active:bg-black/[0.06]"
            onClick={() => navigate("/chats/settings/auto-reply")}
            aria-label="بازگشت به تنظیمات"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-semibold leading-6 text-[#222]">شبیه‌ساز دستیار هوشمند</h1>
            <div className="truncate text-[12.5px] leading-5 text-[#767c86]">
              {booting
                ? "در حال آماده‌سازی…"
                : status === "active"
                  ? "نقش شما: بیمار"
                  : status === "completed"
                    ? "جلسه تمام شد"
                    : "در حال آماده‌سازی…"}
            </div>
          </div>
          <button
            type="button"
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-primary active:bg-black/[0.06] disabled:opacity-50${booting ? " cursor-wait" : ""}`}
            onClick={handleReset}
            disabled={booting || sending}
            aria-label={booting ? "در حال شروع مجدد" : "شروع مجدد"}
            title={booting ? "در حال شروع مجدد…" : "شروع مجدد"}
            aria-busy={booting}
          >
            {booting ? (
              <span className="block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
            ) : (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden
              >
                <path d="M21 12a9 9 0 1 1-2.6-6.3" strokeLinecap="round" />
                <path d="M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>
        </header>
        <div
          className="mx-3 mb-2.5 rounded-xl bg-primary/5 px-3 py-2 text-[12.5px] leading-5 text-primary"
          role="status"
        >
          این محیط شبیه گفتگوی واقعی است؛ پیام‌ها روی تیکت واقعی ذخیره نمی‌شوند.
        </div>
        {error && (
          <div className="mx-3 mb-2.5 rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-600" role="alert">
            {error}
          </div>
        )}
      </div>

      <div
        className="si-sim__messages flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden px-2.5 pb-3 pt-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>.message-list]:mt-auto"
        ref={listRef}
      >
        <MessageList
          ref={messageListRef}
          messages={messages}
          currentUserRemoteId={SIM_PATIENT_REMOTE_ID}
          ticketId={null}
          ticket={simTicket}
          isInitialLoading={booting}
          starterMessageEnabled={false}
          currentUserDisplayName="بیمار"
        />
        {sending && <SmartIntakeTypingIndicator />}
      </div>

      <div className="relative z-[3] shrink-0 px-2.5 pb-[calc(10px+env(safe-area-inset-bottom))]">
        {booting ? (
          <div
            className="flex min-h-[56px] items-center gap-3 rounded-[14px] bg-white px-3.5 py-3 shadow-card"
            role="status"
            aria-live="polite"
            aria-busy="true"
            aria-label="در حال آماده‌سازی شبیه‌ساز"
          >
            <div className="relative h-[34px] w-[34px] shrink-0" aria-hidden>
              <span className="absolute inset-0 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
              <span className="absolute inset-2 animate-pulse rounded-full bg-primary" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <strong className="text-[14px] font-semibold text-[#222]">در حال آماده‌سازی دستیار…</strong>
              <span className="text-[12px] text-[#767c86]">اولین پیام به‌زودی آماده می‌شود</span>
            </div>
          </div>
        ) : status === "completed" ? (
          <div className="flex items-center justify-between gap-3 rounded-[14px] bg-white px-3.5 py-3 text-[14px] text-[#767c86] shadow-card">
            <span>گفتگو با دستیار تمام شد.</span>
            <button
              type="button"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-3.5 text-[13.5px] font-semibold text-white active:opacity-85 disabled:cursor-wait disabled:opacity-85"
              onClick={handleReset}
              disabled={booting || sending}
              aria-busy={booting}
            >
              {booting ? (
                <>
                  <span className="block h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white" aria-hidden />
                  در حال شروع…
                </>
              ) : (
                "شروع مجدد"
              )}
            </button>
          </div>
        ) : (
          <form className="si-sim__reply flex items-end gap-2" onSubmit={handleSend}>
            <div className="flex min-w-0 flex-1 items-center rounded-3xl bg-white px-4 py-2 shadow-card focus-within:ring-1 focus-within:ring-primary/40">
              <textarea
                ref={inputRef}
                className="max-h-32 min-h-[28px] w-full resize-none bg-transparent text-[15px] leading-7 text-[#222] outline-none placeholder:text-[#a3a3a3] disabled:opacity-60"
                placeholder="پیامی بنویسید ..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend(e);
                  }
                }}
                disabled={composeDisabled}
                autoComplete="off"
                enterKeyHint="send"
                inputMode="text"
                rows={1}
                maxLength={4000}
              />
            </div>
            <button
              type="submit"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-opacity active:opacity-85 disabled:bg-slate-200 disabled:text-slate-500"
              disabled={!canSend}
              aria-label="ارسال"
              title={sending ? "منتظر پاسخ دستیار…" : "ارسال"}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="rtl:-scale-x-100" aria-hidden>
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
