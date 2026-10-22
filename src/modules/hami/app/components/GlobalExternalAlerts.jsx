import {
  useEffect,
  useRef,
  useState,
  useCallback,
  createContext,
  useContext,
  useMemo,
} from "react";
import { createPortal } from "react-dom";
import Modal from "@/common/components/atom/modal";
import classNames from "@/common/utils/classNames";
import { subscribeToExternalAlerts } from "../api/wsShared";
import {
  getVisitReadinessAlertsEnabled,
  VISIT_READINESS_ALERT_CATEGORY,
} from "../utils/visitReadinessPreference";
import { playExternalAlertChime } from "../utils/playExternalAlertChime";

const MAX_SEEN_IDS = 400;
/** حداکثر تعداد نوار پیش‌نمایش در حالت جمع‌شده؛ بقیه از طریق «نمایش همه» */
const MAX_VISIBLE_PREVIEW_STRIPS = 3;
const SWIPE_DISMISS_THRESHOLD_PX = 70;

const ExternalAlertsAnchorContext = createContext(null);

/**
 * نقطهٔ قرارگیری نوار پیش‌نمایش بین هدر و بخش اصلی.
 * اولویت: چت → سایدبار fullpage → ابتدای app-window.
 */
export function ExternalPushPreviewAnchor({ variant }) {
  const ctx = useContext(ExternalAlertsAnchorContext);
  const ref = useCallback(
    (node) => {
      if (!ctx) return;
      if (variant === "chat") ctx.setChatAnchor(node);
      else if (variant === "sidebar") ctx.setSidebarAnchor(node);
      else ctx.setAppAnchor(node);
    },
    [ctx, variant]
  );
  return (
    <div
      ref={ref}
      className="external-push-preview-anchor box-border block min-h-0 w-full shrink-0 empty:hidden"
    />
  );
}

function renderStripTitle(title) {
  const raw = String(title || "اعلان");
  const parts = raw.split(/(«[^»]+»)/g).filter(Boolean);

  return parts.map((part, i) => {
    const isQuoted = /^«[^»]+»$/.test(part);
    return (
      <span
        key={`${part}-${i}`}
        className={isQuoted ? "font-extrabold text-primary" : "font-semibold"}
      >
        {part}
      </span>
    );
  });
}

function renderQuotedInlineText(value, normalClassName, quotedClassName) {
  const raw = String(value || "");
  const parts = raw.split(/(«[^»]+»)/g).filter(Boolean);

  return parts.map((part, i) => {
    const isQuoted = /^«[^»]+»$/.test(part);
    return (
      <span
        key={`${part}-${i}`}
        className={isQuoted ? quotedClassName : normalClassName}
      >
        {part}
      </span>
    );
  });
}

function BellGlyph({ className = "h-[1.15rem] w-[1.15rem]" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function AlertModalBody({ a, title, onCloseClick }) {
  return (
    <div className="flex flex-col gap-2.5" dir="rtl">
      <div className="flex w-full items-center gap-2.5 border-b border-slate-100 pb-3 text-start">
        <span className="inline-flex h-[2.15rem] w-[2.15rem] shrink-0 items-center justify-center rounded-[11px] bg-primary/10 text-primary" aria-hidden>
          <BellGlyph />
        </span>
        <span className="min-w-0 flex-1 whitespace-normal text-[0.92rem] font-extrabold leading-[1.45] text-slate-900 [overflow-wrap:anywhere]">
          {title}
        </span>
        <button
          type="button"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white p-0 text-slate-500 active:bg-slate-100 hover:text-slate-900"
          onClick={onCloseClick}
          aria-label="بستن"
          title="بستن"
        >
          <svg width="12" height="12" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </div>

      <p className="m-0 text-[0.84rem] font-bold leading-[1.55] text-slate-800">{String(a.message || "")}</p>

      {a.quote ? (
        <div className="relative rounded-[14px] border border-slate-200 border-s-[3px] border-s-primary bg-slate-50 px-3 py-2.5">
          <span className="pointer-events-none absolute end-2 top-1 select-none font-serif text-[1.45rem] leading-none text-primary/20" aria-hidden>
            «
          </span>
          <p className="m-0 pe-[1.1rem] text-[0.9rem] font-semibold leading-[1.65] text-slate-600">
            {renderQuotedInlineText(a.quote, "text-[0.78rem] font-bold", "text-[0.92rem] font-extrabold text-primary")}
          </p>
        </div>
      ) : null}

      {a.price != null && String(a.price).trim() !== "" ? (
        <div className="inline-flex flex-row items-center gap-1.5 self-start rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1.5">
          <span className="inline-flex h-[1.15rem] w-[1.15rem] items-center justify-center rounded-full bg-amber-500/20 text-[0.7rem] font-extrabold leading-none text-amber-800" aria-hidden>
            $
          </span>
          <span className="whitespace-pre-wrap text-[0.78rem] font-bold leading-[1.35] text-amber-900 [word-break:break-word]">{String(a.price)}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        {Array.isArray(a.buttons)
          ? a.buttons.map((b, i) => (
              <a
                key={`${String(b.url)}-${i}`}
                href={String(b.url || "#")}
                target="_blank"
                rel="noopener noreferrer"
                className="press inline-flex items-center justify-center rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-white no-underline hover:bg-[#2f55e6]"
              >
                {String(b.text || "")}
              </a>
            ))
          : null}
        <button
          type="button"
          className="press inline-flex cursor-pointer items-center justify-center rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:text-primary"
          onClick={onCloseClick}
        >
          بستن
        </button>
      </div>
    </div>
  );
}

/**
 * Provider: children باید شامل {@link ExternalPushPreviewAnchor} درlayout صفحات باشد.
 */
export default function GlobalExternalAlerts({ children }) {
  const [anchors, setAnchors] = useState({ chat: null, sidebar: null, app: null });
  const [previews, setPreviews] = useState([]);
  const [previewListExpanded, setPreviewListExpanded] = useState(false);
  const [swipeOffsets, setSwipeOffsets] = useState({});
  /** اعلان‌هایی که مودال کامل‌شان باز است: [{ id, alert }] */
  const [openModals, setOpenModals] = useState([]);
  const seenIdsRef = useRef(new Set());
  const timersRef = useRef(new Map());
  const expiresAtRef = useRef(new Map());
  const swipeStartXRef = useRef(new Map());
  const suppressClickIdsRef = useRef(new Set());
  const draggingIdsRef = useRef(new Set());

  const setChatAnchor = useCallback((el) => {
    setAnchors((prev) => (prev.chat === el ? prev : { ...prev, chat: el }));
  }, []);
  const setSidebarAnchor = useCallback((el) => {
    setAnchors((prev) => (prev.sidebar === el ? prev : { ...prev, sidebar: el }));
  }, []);
  const setAppAnchor = useCallback((el) => {
    setAnchors((prev) => (prev.app === el ? prev : { ...prev, app: el }));
  }, []);

  const ctxValue = useMemo(
    () => ({
      setChatAnchor,
      setSidebarAnchor,
      setAppAnchor,
    }),
    [setChatAnchor, setSidebarAnchor, setAppAnchor]
  );

  const clearTimer = useCallback((id) => {
    const t = timersRef.current.get(id);
    if (t != null) {
      clearTimeout(t);
      timersRef.current.delete(id);
    }
  }, []);

  const closeModalSafe = useCallback((id) => {
    setOpenModals((list) => (list.some((m) => m.id === id) ? list.filter((m) => m.id !== id) : list));
  }, []);

  const removePreview = useCallback((id) => {
    setPreviews((p) => p.filter((x) => x.id !== id));
  }, []);

  const scheduleFullExpiry = useCallback(
    (id, delayMs) => {
      clearTimer(id);
      if (delayMs <= 0) return;
      const t = setTimeout(() => {
        timersRef.current.delete(id);
        expiresAtRef.current.delete(id);
        removePreview(id);
        closeModalSafe(id);
      }, delayMs);
      timersRef.current.set(id, t);
    },
    [clearTimer, removePreview, closeModalSafe]
  );

  const dismissPreviewOnly = useCallback(
    (id) => {
      clearTimer(id);
      expiresAtRef.current.delete(id);
      removePreview(id);
    },
    [clearTimer, removePreview]
  );

  const handleStripTouchStart = useCallback((id, e) => {
    const touch = e.touches?.[0];
    if (!touch) return;
    swipeStartXRef.current.set(id, touch.clientX);
    draggingIdsRef.current.add(id);
  }, []);

  const handleStripTouchMove = useCallback((id, e) => {
    const startX = swipeStartXRef.current.get(id);
    const touch = e.touches?.[0];
    if (startX == null || !touch) return;
    const deltaX = touch.clientX - startX;
    const clamped = Math.max(-160, Math.min(0, deltaX));
    setSwipeOffsets((prev) => (prev[id] === clamped ? prev : { ...prev, [id]: clamped }));
  }, []);

  const handleStripTouchEnd = useCallback(
    (id, e) => {
      const startX = swipeStartXRef.current.get(id);
      swipeStartXRef.current.delete(id);
      draggingIdsRef.current.delete(id);
      const touch = e.changedTouches?.[0];
      if (startX == null || !touch) return;

      const deltaX = touch.clientX - startX;
      if (deltaX <= -SWIPE_DISMISS_THRESHOLD_PX) {
        suppressClickIdsRef.current.add(id);
        setSwipeOffsets((prev) => ({ ...prev, [id]: -180 }));
        dismissPreviewOnly(id);
        setTimeout(() => suppressClickIdsRef.current.delete(id), 350);
      } else {
        setSwipeOffsets((prev) => ({ ...prev, [id]: 0 }));
      }
    },
    [dismissPreviewOnly]
  );

  const openFullModal = useCallback(
    (id, a) => {
      clearTimer(id);
      const exp = expiresAtRef.current.get(id);
      expiresAtRef.current.delete(id);
      removePreview(id);

      const remainingMs = exp != null ? Math.max(0, exp - Date.now()) : 0;
      if (remainingMs > 0) {
        const t = setTimeout(() => {
          timersRef.current.delete(id);
          closeModalSafe(id);
        }, remainingMs);
        timersRef.current.set(id, t);
      }

      setOpenModals((list) => (list.some((m) => m.id === id) ? list : [...list, { id, alert: a }]));
    },
    [clearTimer, removePreview, closeModalSafe]
  );

  useEffect(() => {
    const hardClose = (id) => {
      clearTimer(id);
      expiresAtRef.current.delete(id);
      removePreview(id);
      closeModalSafe(id);
    };

    const unsub = subscribeToExternalAlerts((evt) => {
      if (evt.type === "external_alert_dismiss" && evt.alert_id) {
        hardClose(evt.alert_id);
        return;
      }

      if (evt.type !== "external_alert" || !evt.alert) return;

      const a = evt.alert;
      const id = a.id != null ? String(a.id) : "";
      if (!id) return;

      const category = a.category || VISIT_READINESS_ALERT_CATEGORY;
      if (category === VISIT_READINESS_ALERT_CATEGORY && !getVisitReadinessAlertsEnabled()) {
        return;
      }

      const seen = seenIdsRef.current;
      if (seen.has(id)) return;
      if (seen.size >= MAX_SEEN_IDS) {
        const first = seen.values().next().value;
        if (first !== undefined) seen.delete(first);
      }
      seen.add(id);

      playExternalAlertChime();

      const ttlSec =
        typeof a.ttl_seconds === "number" && !Number.isNaN(a.ttl_seconds) ? a.ttl_seconds : 120;

      if (ttlSec > 0) {
        expiresAtRef.current.set(id, Date.now() + ttlSec * 1000);
      } else {
        expiresAtRef.current.delete(id);
      }

      setPreviews((p) => (p.some((x) => x.id === id) ? p : [...p, { id, alert: a }]));

      if (ttlSec > 0) {
        scheduleFullExpiry(id, ttlSec * 1000);
      }
    });

    return () => {
      unsub();
      timersRef.current.forEach((tid) => clearTimeout(tid));
      timersRef.current.clear();
      expiresAtRef.current.clear();
    };
  }, [clearTimer, closeModalSafe, removePreview, scheduleFullExpiry]);

  useEffect(() => {
    if (previews.length <= MAX_VISIBLE_PREVIEW_STRIPS) {
      setPreviewListExpanded(false);
    }
  }, [previews.length]);

  const stripRows = useMemo(() => {
    if (previews.length === 0) return [];
    const newestFirst = [...previews].reverse();
    if (previewListExpanded || previews.length <= MAX_VISIBLE_PREVIEW_STRIPS) {
      return newestFirst;
    }
    return newestFirst.slice(0, MAX_VISIBLE_PREVIEW_STRIPS);
  }, [previews, previewListExpanded]);

  const hasOverflow = previews.length > MAX_VISIBLE_PREVIEW_STRIPS;
  const hiddenPreviewCount = previews.length - MAX_VISIBLE_PREVIEW_STRIPS;

  const portalTarget = useMemo(() => {
    if (anchors.chat?.isConnected) return anchors.chat;
    if (anchors.sidebar?.isConnected) return anchors.sidebar;
    if (anchors.app?.isConnected) return anchors.app;
    return typeof document !== "undefined" ? document.body : null;
  }, [anchors]);

  const isFloatingFallback = portalTarget != null && portalTarget === document.body;

  const previewHost =
    previews.length > 0 ? (
      <div
        className={classNames(
          "box-border flex flex-col items-stretch gap-2",
          isFloatingFallback
            ? "pointer-events-none fixed inset-x-3 top-[max(10px,env(safe-area-inset-top,0px))] z-[10050] mx-auto w-[min(420px,calc(100%-24px))] max-w-[min(420px,calc(100%-24px))] [&>*]:pointer-events-auto"
            : "relative w-full"
        )}
        dir="rtl"
        id="external-push-preview-list"
      >
        {stripRows.map(({ id, alert: a }) => (
          (() => {
            const swipeX = swipeOffsets[id] || 0;
            const swipeDistance = Math.max(0, -swipeX);
            const revealProgress = Math.min(1, swipeDistance / SWIPE_DISMISS_THRESHOLD_PX);
            return (
          <div
            key={id}
            className="relative box-border flex w-full shrink-0 cursor-pointer touch-pan-y items-center gap-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card animate-[doctor-fade-up_0.42s_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none"
            style={{
              opacity: Math.max(0.45, 1 - Math.abs((swipeOffsets[id] || 0) / 220)),
              transition: draggingIdsRef.current.has(id) ? "none" : "opacity 160ms ease",
            }}
            role="group"
            onClick={() => {
              if (suppressClickIdsRef.current.has(id)) return;
              openFullModal(id, a);
            }}
            onTouchStart={(e) => handleStripTouchStart(id, e)}
            onTouchMove={(e) => handleStripTouchMove(id, e)}
            onTouchEnd={(e) => handleStripTouchEnd(id, e)}
            onTouchCancel={() => {
              swipeStartXRef.current.delete(id);
              draggingIdsRef.current.delete(id);
              setSwipeOffsets((prev) => ({ ...prev, [id]: 0 }));
            }}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openFullModal(id, a);
              }
            }}
            tabIndex={0}
            aria-label={`اعلان: ${a.title || "اعلان"} — برای جزئیات کلیک یا Enter بزنید`}
          >
            <span
              className="pointer-events-none absolute end-3 top-1/2 inline-flex h-[1.2rem] w-[1.2rem] items-center justify-center rounded-full border border-red-200 bg-red-50 text-[0.66rem] font-extrabold leading-none text-red-600"
              style={{
                opacity: revealProgress,
                transform: `translateY(-50%) scale(${0.5 + revealProgress * 0.9})`,
              }}
              aria-hidden
            >
              ✕
            </span>
            <div
              className="box-border flex w-full min-w-0 items-center gap-2 py-2 pe-[0.65rem] ps-2 will-change-transform max-[480px]:gap-[0.45rem]"
              style={{
                transform: `translateX(${swipeX}px)`,
                transition: draggingIdsRef.current.has(id) ? "none" : "transform 160ms ease",
              }}
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary" aria-hidden>
                <BellGlyph className="block h-[1.05rem] w-[1.05rem]" />
              </span>
              <p className="m-0 line-clamp-2 min-w-0 flex-1 whitespace-normal text-start text-[0.8rem] font-bold leading-[1.45] text-slate-900 [word-break:break-word] max-[480px]:text-[0.74rem]">{renderStripTitle(a.title)}</p>
              <button
                type="button"
                className="press shrink-0 cursor-pointer whitespace-nowrap rounded-full border-none bg-primary px-[0.7rem] py-1 text-[0.7rem] font-bold leading-[1.35] text-white max-[480px]:px-[0.55rem] max-[480px]:text-[0.66rem]"
                onClick={(e) => {
                  e.stopPropagation();
                  openFullModal(id, a);
                }}
              >
                مشاهده
              </button>
              <button
                type="button"
                className="press inline-flex h-[1.65rem] w-[1.65rem] shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-slate-50 p-0 text-slate-500 hover:text-slate-900"
                aria-label="بستن اعلان"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissPreviewOnly(id);
                }}
              >
                <svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M5 5l10 10M15 5L5 15" />
                </svg>
              </button>
            </div>
          </div>
            );
          })()
        ))}
        {hasOverflow && !previewListExpanded ? (
          <button
            type="button"
            className="press flex w-full cursor-pointer flex-wrap items-center justify-center gap-[0.45rem] rounded-full border border-slate-200 bg-white px-3 py-[0.4rem] text-[0.72rem] font-bold text-slate-500 hover:text-primary"
            onClick={() => setPreviewListExpanded(true)}
            aria-expanded="false"
            aria-controls="external-push-preview-list"
          >
            <span className="font-semibold opacity-90">
              {hiddenPreviewCount} اعلان دیگر
            </span>
            <span className="font-extrabold text-primary">نمایش همه</span>
          </button>
        ) : null}
        {hasOverflow && previewListExpanded ? (
          <button
            type="button"
            className="press flex w-full cursor-pointer flex-wrap items-center justify-center gap-[0.45rem] rounded-full border border-slate-200 bg-slate-50 px-3 py-[0.4rem] text-[0.72rem] font-bold text-slate-500 hover:text-primary"
            onClick={() => setPreviewListExpanded(false)}
            aria-expanded="true"
            aria-controls="external-push-preview-list"
          >
            <span className="font-extrabold text-primary">جمع‌کردن لیست</span>
          </button>
        ) : null}
      </div>
    ) : null;

  return (
    <ExternalAlertsAnchorContext.Provider value={ctxValue}>
      {children}
      {openModals.map(({ id, alert: a }) => (
        <Modal
          key={id}
          isOpen
          dismissible={false}
          bindHistory={false}
          noHeader
          noLine
          name={`external-alert-${id}`}
          onClose={() => {
            clearTimer(id);
            closeModalSafe(id);
          }}
        >
          <AlertModalBody
            a={a}
            title={a.title || "اعلان"}
            onCloseClick={() => {
              clearTimer(id);
              closeModalSafe(id);
            }}
          />
        </Modal>
      ))}
      {portalTarget && previewHost ? createPortal(previewHost, portalTarget) : null}
    </ExternalAlertsAnchorContext.Provider>
  );
}
