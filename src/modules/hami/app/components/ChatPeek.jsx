import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { readTicketCacheSync } from "../utils/ticketCache";
import { loadTicketFromNetwork } from "../utils/prefetchTicket";
import { getMessageBodyPlainText } from "../utils/formatMessageBody";
import classNames from "@/common/utils/classNames";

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
      className="fixed inset-0 z-[10060] flex items-start justify-center overflow-y-auto overscroll-contain touch-pan-y bg-black/35 px-3.5 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[6px] animate-doctor-backdrop-in motion-reduce:animate-none [direction:rtl]"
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
        className="my-auto flex max-h-full w-full max-w-[420px] flex-col gap-2.5 animate-doctor-scale-in motion-reduce:animate-none"
        onClick={(e) => {
          e.stopPropagation();
          // جای خالیِ کنار کارت و منو هم مثل بیرون است
          if (e.target === e.currentTarget) dismiss();
        }}
      >
        <div className="flex min-h-[120px] w-full flex-[0_1_auto] flex-col overflow-hidden rounded-2xl bg-[color:var(--messenger-wallpaper-base,#eef1f6)] text-start text-[color:var(--color-text-primary,#111)] shadow-[0_12px_40px_rgba(0,0,0,0.3)]">
          <button type="button" className="flex w-full flex-none cursor-pointer items-center gap-2.5 px-3 py-2.5 text-start text-inherit [background:var(--chat-glass-bg,#fff)]" onClick={(e) => { e.stopPropagation(); dismiss(() => onOpen?.(fakeEvent)); }} aria-label="باز کردن گفتگو">
            {avatar}
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-[15px] font-semibold">{title || "گفتگو"}</span>
              {subtitle ? <span className="truncate text-xs text-[color:var(--color-text-secondary,#707579)]">{subtitle}</span> : null}
            </span>
          </button>
          <div className="flex max-h-[46vh] min-h-0 flex-auto cursor-pointer touch-pan-y flex-col gap-1.5 overflow-y-auto overscroll-contain p-2.5 [&>:first-child]:mt-auto" ref={msgsRef} onClick={(e) => { e.stopPropagation(); dismiss(() => onOpen?.(fakeEvent)); }}>
            {messages == null ? (
              <span className="h-[22px] w-[22px] self-center rounded-full border-2 border-[color:var(--color-text-secondary,#9aa3ad)] border-t-transparent animate-spin" aria-hidden />
            ) : last.length === 0 ? (
              <span className="self-center text-[13px] text-[color:var(--color-text-secondary,#707579)]">هنوز پیامی نیست</span>
            ) : (
              last.map((m, i) => {
                const text =
                  getMessageBodyPlainText(m.body ?? m.content ?? "").trim() || attachmentLabel(m) || "پیام";
                const mine = isMine(m, currentUserRemoteId);
                return (
                  <span
                    key={m.id ?? i}
                    className={classNames(
                      "flex max-w-[80%] flex-wrap items-end gap-x-2 gap-y-0.5 rounded-[14px] px-2.5 py-1.5 text-[13px] leading-[1.7]",
                      m.system
                        ? "self-center bg-transparent text-xs text-[color:var(--color-text-secondary,#707579)]"
                        : mine
                          ? "self-start bg-[#dce8ff] [[data-theme=dark]_&]:bg-[#2b3a5c]"
                          : "self-end [background:var(--chat-glass-bg,#fff)]"
                    )}
                  >
                    <span className="overflow-hidden whitespace-pre-wrap [overflow-wrap:anywhere] [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:4]">{text}</span>
                    <span className="ms-auto text-[10px] text-[color:var(--color-text-secondary,#707579)]">{formatTime(m.created_at)}</span>
                  </span>
                );
              })
            )}
          </div>
        </div>
        <div className="min-w-[220px] flex-none self-start overflow-hidden rounded-[14px] text-[color:var(--color-text-primary,#111)] shadow-[0_8px_30px_rgba(0,0,0,0.25)] [background:var(--chat-glass-bg,#fff)]" role="menu">
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              role="menuitem"
              className={classNames(
                "flex w-full cursor-pointer items-center gap-3.5 border-b border-[color:var(--chat-glass-border,#e7e7e7)] bg-transparent px-4 py-[11px] text-start text-sm last:border-b-0 enabled:hover:bg-[rgba(112,117,121,0.08)] disabled:cursor-progress disabled:opacity-55",
                it.danger ? "text-[#e53935]" : "text-inherit"
              )}
              onClick={(e) => {
                e.stopPropagation();
                if (it.disabled) return;
                dismiss(() => it.onClick?.(fakeEvent));
              }}
              disabled={it.disabled}
            >
              <span
                className={classNames(
                  "inline-flex w-5 justify-center",
                  it.danger ? "text-[#e53935]" : "text-[color:var(--color-text-secondary,#707579)]"
                )}
                aria-hidden
              >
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
