import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { readTicketCacheSync } from "../utils/ticketCache";
import { loadTicketFromNetwork } from "../utils/prefetchTicket";
import { getMessageBodyPlainText } from "../utils/formatMessageBody";
import "./ChatPeek.css";

// چند پیام آخر، که با اسکرول داخل پیش‌نمایش دیده می‌شوند
const PEEK_MESSAGES = 40;

function isMine(msg, currentUserRemoteId) {
  if (!msg || msg.system) return false;
  if (msg.is_current_user_owner === true) return true;
  if (currentUserRemoteId == null) return false;
  const senderId = msg.sender_remote_id ?? msg.user?.remote_id ?? msg.user?.id;
  return senderId != null && Number(senderId) === Number(currentUserRemoteId);
}

function attachmentLabel(msg) {
  const list = Array.isArray(msg?.attachments) ? msg.attachments : [];
  if (!list.length) return "";
  const a = list[0] || {};
  const type = String(a.mimetype || a.type || "").toLowerCase();
  const name = String(a.name || a.filename || "").toLowerCase();
  if (type.startsWith("image/") || /\.(png|jpe?g|webp|gif|heic)$/.test(name)) return "🖼 عکس";
  if (type.startsWith("video/") || /\.(mp4|mov)$/.test(name)) return "🎬 ویدیو";
  if (type.startsWith("audio/") || /\.(ogg|mp3|m4a|wav|webm)$/.test(name)) return "🎤 پیام صوتی";
  return "📎 فایل";
}

function formatTime(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });
}

/**
 * پیش‌نمایش گفتگو مثل تلگرام: با نگه داشتن انگشت (یا کلیک راست) روی یک گفتگو،
 * چند پیام آخر بدون باز کردن آن دیده می‌شود و منوی کارها زیرش می‌آید.
 * فقط می‌خواند، پس پیام‌ها «دیده‌شده» نمی‌شوند.
 */
export default function ChatPeek({ ticketId, title, subtitle, avatar, currentUserRemoteId, items, onOpen, onClose }) {
  // دکمه‌ی برگشت گوشی فقط پیش‌نمایش را می‌بندد، نه کل برنامه را.
  // یک قدم در تاریخچه می‌گذاریم؛ هر بستنی (برگشت، لمس بیرون، Esc، یا یک کار از منو)
  // اول همان قدم را برمی‌دارد و بعد کارش را انجام می‌دهد، تا رفتن به گفتگو یا
  // حالت انتخاب با برگشتِ دیرتر خراب نشود.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pushedRef = useRef(false);
  const afterCloseRef = useRef(null);
  useEffect(() => {
    window.history.pushState({ hamiOverlay: true, hamiPeek: true }, "");
    pushedRef.current = true;
    const onPop = () => {
      if (!pushedRef.current) return;
      pushedRef.current = false;
      const after = afterCloseRef.current;
      afterCloseRef.current = null;
      onCloseRef.current?.();
      after?.();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // اگر از جای دیگری بسته شد و قدم هنوز هست، بی‌صدا برش دار
      if (pushedRef.current && window.history.state?.hamiPeek) {
        pushedRef.current = false;
        window.history.back();
      }
    };
  }, []);
  const dismiss = (after) => {
    if (pushedRef.current) {
      afterCloseRef.current = after || null;
      window.history.back();
      return;
    }
    onCloseRef.current?.();
    after?.();
  };
  const fakeEvent = { stopPropagation() {}, preventDefault() {} };
  const [messages, setMessages] = useState(() => {
    const cached = readTicketCacheSync(ticketId, { includeStale: true });
    return Array.isArray(cached?.contents) && cached.contents.length ? cached.contents : null;
  });

  useEffect(() => {
    let alive = true;
    loadTicketFromNetwork(ticketId).then((res) => {
      if (!alive) return;
      if (Array.isArray(res?.ticket?.contents)) setMessages(res.ticket.contents);
      else setMessages((prev) => prev || []);
    });
    return () => {
      alive = false;
    };
  }, [ticketId]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const last = (messages || []).filter((m) => m && !m.deleted_at).slice(-PEEK_MESSAGES);
  const msgsRef = useRef(null);
  // مثل خود گفتگو: از پایین شروع کن، کاربر رو به بالا اسکرول می‌کند
  useLayoutEffect(() => {
    const el = msgsRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last.length]);

  const node = (
    <div
      className="chat-peek"
      role="dialog"
      aria-modal="true"
      aria-label={`پیش‌نمایش ${title || "گفتگو"}`}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        dismiss();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className="chat-peek__stack"
        onClick={(e) => {
          e.stopPropagation();
          // جای خالیِ کنار کارت و منو هم مثل بیرون است
          if (e.target === e.currentTarget) dismiss();
        }}
      >
        <div className="chat-peek__card">
          <button type="button" className="chat-peek__head" onClick={(e) => { e.stopPropagation(); dismiss(() => onOpen?.(fakeEvent)); }} aria-label="باز کردن گفتگو">
            {avatar}
            <span className="chat-peek__head-text">
              <span className="chat-peek__title">{title || "گفتگو"}</span>
              {subtitle ? <span className="chat-peek__sub">{subtitle}</span> : null}
            </span>
          </button>
          <div className="chat-peek__msgs" ref={msgsRef} onClick={(e) => { e.stopPropagation(); dismiss(() => onOpen?.(fakeEvent)); }}>
            {messages == null ? (
              <span className="chat-peek__loading" aria-hidden />
            ) : last.length === 0 ? (
              <span className="chat-peek__empty">هنوز پیامی نیست</span>
            ) : (
              last.map((m, i) => {
                const text =
                  getMessageBodyPlainText(m.body ?? m.content ?? "").trim() || attachmentLabel(m) || "پیام";
                const mine = isMine(m, currentUserRemoteId);
                return (
                  <span
                    key={m.id ?? i}
                    className={`chat-peek__msg${mine ? " chat-peek__msg--mine" : ""}${m.system ? " chat-peek__msg--system" : ""}`}
                  >
                    <span className="chat-peek__msg-text">{text}</span>
                    <span className="chat-peek__msg-time">{formatTime(m.created_at)}</span>
                  </span>
                );
              })
            )}
          </div>
        </div>
        <div className="chat-peek__menu" role="menu">
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              role="menuitem"
              className={`chat-peek__item${it.danger ? " chat-peek__item--danger" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                if (it.disabled) return;
                dismiss(() => it.onClick?.(fakeEvent));
              }}
              disabled={it.disabled}
            >
              <span className="chat-peek__item-icon" aria-hidden>
                {it.icon}
              </span>
              {it.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") return node;
  return createPortal(node, document.body);
}
