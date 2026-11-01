import Loading from "@/common/components/atom/loading";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SETTINGS_PAGE_BG } from "@/common/components/settings/settingsList";
import { POPUP_MENU, POPUP_MENU_ITEM, POPUP_MENU_ITEM_DANGER } from "../styles/popupMenu.js";
import { createPortal } from "react-dom";
import { readTicketCacheSync } from "../utils/ticketCache";
import { fetchLatestTicketMessages } from "../utils/prefetchTicket";
import { getMessageBodyPlainText } from "../utils/formatMessageBody";
import classNames from "@/common/utils/classNames";

// قدمِ تاریخچه‌ی پیش‌نمایشی که بسته شده و هنوز برداشته نشده (نگاه کنید به effect تاریخچه در ChatPeek)
let pendingPeekBack = null;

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
 * پیش‌نمایش گفت‌وگو مثل تلگرام: با نگه داشتن انگشت (یا کلیک راست) روی یک گفت‌وگو،
 * چند پیام آخر بدون باز کردن آن دیده می‌شود و منوی کارها زیرش می‌آید.
 * فقط می‌خواند، پس پیام‌ها «دیده‌شده» نمی‌شوند.
 */
export default function ChatPeek({ ticketId, title, subtitle, avatar, currentUserRemoteId, items, onOpen, onClose }) {
  // دکمه‌ی برگشت گوشی فقط پیش‌نمایش را می‌بندد، نه کل برنامه را.
  // یک قدم در تاریخچه می‌گذاریم؛ هر بستنی (برگشت، لمس بیرون، Esc، یا یک کار از منو)
  // اول همان قدم را برمی‌دارد و بعد کارش را انجام می‌دهد، تا رفتن به گفت‌وگو یا
  // حالت انتخاب با برگشتِ دیرتر خراب نشود.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pushedRef = useRef(false);
  const afterCloseRef = useRef(null);
  useEffect(() => {
    if (pendingPeekBack) {
      // re-mounted in the same tick (StrictMode's effect replay): keep the step already in history,
      // or its delayed back() would land on this peek and close it the moment it opened
      window.clearTimeout(pendingPeekBack);
      pendingPeekBack = null;
    } else {
      window.history.pushState({ hamiOverlay: true, hamiPeek: true }, "");
    }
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
      // اگر از جای دیگری بسته شد و قدم هنوز هست، بی‌صدا برش دار (یک تیک بعد، تا اجرای دوباره‌ی effect آن را نگه دارد)
      if (pushedRef.current && window.history.state?.hamiPeek) {
        pushedRef.current = false;
        pendingPeekBack = window.setTimeout(() => {
          pendingPeekBack = null;
          if (window.history.state?.hamiPeek) window.history.back();
        }, 0);
      }
    };
  }, []);
  const closingRef = useRef(false);
  const dismiss = (after) => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (pushedRef.current) {
      afterCloseRef.current = after || null;
      window.history.back();
      return;
    }
    onCloseRef.current?.();
    after?.();
  };
  const fakeEvent = { stopPropagation() {}, preventDefault() {} };
  // Chrome on Android gives no click for the first tap after a long press (the one that opened
  // this peek): the finger's release counts too, or that tap only highlights the item
  const onTouchRelease = (e, act) => {
    if (e.pointerType !== "touch") return;
    // the peek is gone before a late click lands: it must not reach the row underneath
    const swallow = (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 500);
    act();
  };
  const [messages, setMessages] = useState(() => {
    const cached = readTicketCacheSync(ticketId, { includeStale: true });
    return Array.isArray(cached?.contents) && cached.contents.length ? cached.contents : null;
  });
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    // a peek must not count as opening the chat (seen, status): the read-only messages route
    fetchLatestTicketMessages(ticketId).then((res) => {
      if (!alive) return;
      if (res) setMessages(res.messages);
      else {
        setLoadFailed(true);
        setMessages((prev) => prev || []);
      }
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
  // مثل خود گفت‌وگو: از پایین شروع کن، کاربر رو به بالا اسکرول می‌کند
  useLayoutEffect(() => {
    const el = msgsRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last.length]);

  const node = (
    <div
      data-hide-bottom-nav=""
      className="fixed inset-0 z-[10060] flex items-start justify-center overflow-y-auto overscroll-contain touch-pan-y bg-black/35 px-3.5 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] animate-doctor-backdrop-in motion-reduce:animate-none [direction:rtl]"
      role="dialog"
      aria-modal="true"
      aria-label={`پیش‌نمایش ${title || "گفت‌وگو"}`}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        dismiss();
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerUp={(e) => {
        if (e.target === e.currentTarget) onTouchRelease(e, () => dismiss());
      }}
    >
      <div
        className="my-auto flex max-h-full w-full max-w-[420px] flex-col gap-2.5 animate-doctor-scale-in motion-reduce:animate-none"
        onClick={(e) => {
          e.stopPropagation();
          // جای خالیِ کنار کارت و منو هم مثل بیرون است
          if (e.target === e.currentTarget) dismiss();
        }}
      >
        <div className={classNames("flex min-h-[120px] w-full flex-[0_1_auto] flex-col overflow-hidden rounded-2xl text-start text-slate-900", SETTINGS_PAGE_BG)}>
          <button type="button" className="flex w-full flex-none cursor-pointer items-center gap-2.5 px-3 py-2.5 text-start text-inherit bg-white" onClick={(e) => { e.stopPropagation(); dismiss(() => onOpen?.(fakeEvent)); }} aria-label="باز کردن گفت‌وگو">
            {avatar}
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-[15px] font-semibold">{title || "گفت‌وگو"}</span>
              {subtitle ? <span className="truncate text-xs text-slate-500">{subtitle}</span> : null}
            </span>
          </button>
          {/* a fixed height: messages arriving must not grow the card and move the menu under the finger */}
          <div className="flex h-[46vh] min-h-0 flex-auto cursor-pointer touch-pan-y flex-col gap-1.5 overflow-y-auto overscroll-contain p-2.5 [&>:first-child]:mt-auto" ref={msgsRef} onClick={(e) => { e.stopPropagation(); dismiss(() => onOpen?.(fakeEvent)); }}>
            {messages == null ? (
              <Loading className="mb-auto self-center" />
            ) : last.length === 0 ? (
              <span className="mb-auto self-center text-[13px] text-slate-500">
                {loadFailed ? "پیام‌ها بارگذاری نشد" : "هنوز پیامی نیست"}
              </span>
            ) : (
              last.map((m, i) => {
                const text =
                  getMessageBodyPlainText(m.body ?? m.content ?? "").trim() || attachmentLabel(m) || "پیام";
                const mine = isMine(m, currentUserRemoteId);
                return (
                  <span
                    key={m.id ?? i}
                    className={classNames(
                      "flex max-w-[80%] flex-wrap items-end gap-x-2 gap-y-0.5 rounded-2xl px-2.5 py-1.5 text-[13px] leading-[1.7]",
                      m.system
                        ? "self-center bg-transparent text-xs text-slate-500"
                        : mine
                          ? "self-start bg-primary/10"
                          : "self-end bg-white"
                    )}
                  >
                    <span className="overflow-hidden whitespace-pre-wrap [overflow-wrap:anywhere] [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:4]">{text}</span>
                    <span className="ms-auto text-[10px] text-slate-500">{formatTime(m.created_at)}</span>
                  </span>
                );
              })
            )}
          </div>
        </div>
        <div className={classNames("min-w-[220px] flex-none self-start", POPUP_MENU)} role="menu">
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              role="menuitem"
              className={classNames(
                it.danger ? POPUP_MENU_ITEM_DANGER : POPUP_MENU_ITEM
              )}
              onClick={(e) => {
                e.stopPropagation();
                if (it.disabled) return;
                dismiss(() => it.onClick?.(fakeEvent));
              }}
              onPointerUp={(e) => {
                if (!it.disabled) onTouchRelease(e, () => dismiss(() => it.onClick?.(fakeEvent)));
              }}
              disabled={it.disabled}
            >
              <span
                className={classNames(
                  "inline-flex w-[22px] justify-center [&_svg]:!h-[22px] [&_svg]:!w-[22px]",
                  it.danger ? "text-red-600" : "text-slate-500"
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
