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
import { modals } from "@mantine/modals";
import { Text, Group, Button, Stack, Box } from "@mantine/core";
import { subscribeToExternalAlerts } from "../api/wsShared";
import {
  getVisitReadinessAlertsEnabled,
  VISIT_READINESS_ALERT_CATEGORY,
} from "../utils/visitReadinessPreference";
import { playExternalAlertChime } from "../utils/playExternalAlertChime";
import "./GlobalExternalAlerts.css";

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
      className={`external-push-preview-anchor external-push-preview-anchor--${variant || "app"}`}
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
        className={isQuoted ? "external-push-strip__title-quoted" : "external-push-strip__title-text"}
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

function BellGlyph({ className = "external-push-modal__icon-svg" }) {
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

function AlertModalBody({ a, onCloseClick }) {
  return (
    <>
      <Stack gap="sm" className="external-push-modal__stack">
        <Text component="p" className="external-push-modal__message" fz="sm" lh={1.6}>
          {String(a.message || "")}
        </Text>

        {a.quote ? (
          <Box className="external-push-modal__quote">
            <span className="external-push-modal__quote-mark" aria-hidden>
              «
            </span>
            <Text component="p" className="external-push-modal__quote-text" fz="xs" lh={1.55}>
              {renderQuotedInlineText(
                a.quote,
                "external-push-modal__inline-text",
                "external-push-modal__inline-quoted"
              )}
            </Text>
          </Box>
        ) : null}

        {a.price != null && String(a.price).trim() !== "" ? (
          <div className="external-push-modal__price">
            <span className="external-push-modal__price-icon" aria-hidden>
              $
            </span>
            <span className="external-push-modal__price-value">{String(a.price)}</span>
          </div>
        ) : null}

        <Group gap="xs" wrap="wrap" justify="flex-end" mt={4} className="external-push-modal__actions">
          {Array.isArray(a.buttons)
            ? a.buttons.map((b, i) => (
                <Button
                  key={`${String(b.url)}-${i}`}
                  component="a"
                  href={String(b.url || "#")}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="filled"
                  size="xs"
                  radius="xl"
                  className="external-push-modal__btn-link"
                >
                  {String(b.text || "")}
                </Button>
              ))
            : null}
          <Button
            variant="default"
            size="xs"
            radius="xl"
            className="external-push-modal__btn-close"
            onClick={onCloseClick}
          >
            بستن
          </Button>
        </Group>
      </Stack>
    </>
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
    try {
      modals.close(id);
    } catch {
      /* noop */
    }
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

      const innerTitle = a.title || "اعلان";

      const closeAllForThis = () => {
        clearTimer(id);
        closeModalSafe(id);
      };

      modals.open({
        modalId: id,
        centered: true,
        dir: "rtl",
        size: "26rem",
        radius: "lg",
        withCloseButton: false,
        closeOnClickOutside: false,
        overlayProps: {
          backgroundOpacity: 0.42,
          blur: 6,
          color: "#0f172a",
        },
        classNames: {
          root: "external-push-modal__root",
          inner: "external-push-modal__inner",
          content: "external-push-modal__content",
          header: "external-push-modal__header",
          body: "external-push-modal__body",
          title: "external-push-modal__title-wrap",
          close: "external-push-modal__close",
        },
        title: (
          <div className="external-push-modal__title-row">
            <span className="external-push-modal__icon-ring" aria-hidden>
              <BellGlyph />
            </span>
            <span className="external-push-modal__title-text">{innerTitle}</span>
            <button
              type="button"
              className="external-push-modal__header-close"
              onClick={closeAllForThis}
              aria-label="بستن"
              title="بستن"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>
        ),
        children: <AlertModalBody a={a} onCloseClick={closeAllForThis} />,
        onClose: () => {
          clearTimer(id);
        },
      });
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
        className={`external-push-strip-host${isFloatingFallback ? " external-push-strip-host--floating" : " external-push-strip-host--inline"}`}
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
            className="external-push-strip"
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
              className="external-push-strip__swipe-dismiss-indicator"
              style={{
                opacity: revealProgress,
                transform: `translateY(-50%) scale(${0.5 + revealProgress * 0.9})`,
              }}
              aria-hidden
            >
              ✕
            </span>
            <div
              className="external-push-strip__content"
              style={{
                transform: `translateX(${swipeX}px)`,
                transition: draggingIdsRef.current.has(id) ? "none" : "transform 160ms ease",
              }}
            >
              <span className="external-push-strip__icon-ring" aria-hidden>
                <BellGlyph className="external-push-strip__icon-svg" />
              </span>
              <p className="external-push-strip__title">{renderStripTitle(a.title)}</p>
              <button
                type="button"
                className="external-push-strip__view-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  openFullModal(id, a);
                }}
              >
                مشاهده
              </button>
              <button
                type="button"
                className="external-push-strip__close"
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
            className="external-push-strip-list-toggle"
            onClick={() => setPreviewListExpanded(true)}
            aria-expanded="false"
            aria-controls="external-push-preview-list"
          >
            <span className="external-push-strip-list-toggle__label">
              {hiddenPreviewCount} اعلان دیگر
            </span>
            <span className="external-push-strip-list-toggle__action">نمایش همه</span>
          </button>
        ) : null}
        {hasOverflow && previewListExpanded ? (
          <button
            type="button"
            className="external-push-strip-list-toggle external-push-strip-list-toggle--collapse"
            onClick={() => setPreviewListExpanded(false)}
            aria-expanded="true"
            aria-controls="external-push-preview-list"
          >
            <span className="external-push-strip-list-toggle__action">جمع‌کردن لیست</span>
          </button>
        ) : null}
      </div>
    ) : null;

  return (
    <ExternalAlertsAnchorContext.Provider value={ctxValue}>
      {children}
      {portalTarget && previewHost ? createPortal(previewHost, portalTarget) : null}
    </ExternalAlertsAnchorContext.Provider>
  );
}
