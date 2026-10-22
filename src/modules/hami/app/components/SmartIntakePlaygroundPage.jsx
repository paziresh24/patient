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
import "./ChatPage.css";
import "./ChatHeader.css";
import "./ReplyForm.css";
import "./SmartIntakePlaygroundPage.css";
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
    <div className="chat-page si-sim si-playground" dir="rtl">
      <div className="si-sim__top">
        <header className="chat-header si-sim__header">
          <div className="chat-header__user">
            <button
              type="button"
              className="chat-header__btn si-sim__back"
              onClick={() => navigate("/chats/settings/auto-reply")}
              aria-label="بازگشت به تنظیمات"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <div className="chat-header__info-pill chat-header__info-pill--solo">
              <div className="chat-header__name-wrap chat-header__name-wrap--solo">
                <h1 className="chat-header__name">شبیه‌ساز دستیار هوشمند</h1>
                <div className="chat-header__person-meta">
                  <span>
                    {booting
                      ? "در حال آماده‌سازی…"
                      : status === "active"
                        ? "نقش شما: بیمار"
                        : status === "completed"
                          ? "جلسه تمام شد"
                          : "در حال آماده‌سازی…"}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="chat-header__actions">
            <button
              type="button"
              className={`chat-header__btn si-sim__reset-btn${booting ? " is-loading" : ""}`}
              onClick={handleReset}
              disabled={booting || sending}
              aria-label={booting ? "در حال شروع مجدد" : "شروع مجدد"}
              title={booting ? "در حال شروع مجدد…" : "شروع مجدد"}
              aria-busy={booting}
            >
              {booting ? (
                <span className="si-sim__reset-spinner" aria-hidden />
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
          </div>
        </header>
        <div className="si-sim__banner" role="status">
          این محیط شبیه گفتگوی واقعی است؛ پیام‌ها روی تیکت واقعی ذخیره نمی‌شوند.
        </div>
        {error && (
          <div className="si-sim__error" role="alert">
            {error}
          </div>
        )}
      </div>

      <div className="si-sim__messages" ref={listRef}>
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

      <div className="si-sim__compose">
        {booting ? (
          <div
            className="si-sim__compose-loading"
            role="status"
            aria-live="polite"
            aria-busy="true"
            aria-label="در حال آماده‌سازی شبیه‌ساز"
          >
            <div className="si-sim__compose-loading-orb" aria-hidden>
              <span className="si-sim__compose-loading-ring" />
              <span className="si-sim__compose-loading-core" />
            </div>
            <div className="si-sim__compose-loading-copy">
              <strong>در حال آماده‌سازی دستیار…</strong>
              <span>اولین پیام به‌زودی آماده می‌شود</span>
            </div>
            <div className="si-sim__compose-loading-dots" aria-hidden>
              <span />
              <span />
              <span />
            </div>
          </div>
        ) : status === "completed" ? (
          <div className="si-sim__done-bar">
            <span>گفتگو با دستیار تمام شد.</span>
            <button
              type="button"
              onClick={handleReset}
              disabled={booting || sending}
              aria-busy={booting}
            >
              {booting ? (
                <>
                  <span className="si-sim__reset-spinner si-sim__reset-spinner--on-dark" aria-hidden />
                  در حال شروع…
                </>
              ) : (
                "شروع مجدد"
              )}
            </button>
          </div>
        ) : (
          <form className="reply-form si-sim__reply" onSubmit={handleSend}>
            <div className="reply-form__compose-row">
              <div className="modern-reply-container">
                <div className="reply-form__row reply-input-section">
                  <textarea
                    ref={inputRef}
                    className="reply-form__input"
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
              </div>
              <div className="reply-form__send-outside reply-form__primary-action reply-form__primary-action--send">
                <button
                  type="submit"
                  className="modern-send-btn modern-send-btn--primary"
                  disabled={!canSend}
                  aria-label="ارسال"
                  title={sending ? "منتظر پاسخ دستیار…" : "ارسال"}
                >
                  <span className="reply-form__primary-action-icon reply-form__primary-action-icon--send" aria-hidden>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="22" y1="2" x2="11" y2="13" />
                      <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
