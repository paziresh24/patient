/**
 * Shared pieces of the Telegram-style message menu (long-press / right-click on a bubble): the
 * dimmed scrim, the lit copy of the bubble, the measured placement of the reaction capsule + menu,
 * and the ghost-click shield. Used by chat messages (MessageList) and announcement posts.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSheetHistory } from "@/common/hooks/useSheetHistory";

export function isMobileMessageInteraction() {
  if (typeof window === "undefined") return false;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  // a touch screen, not a narrow window: with a mouse, right-click opens the menu at any width
  return window.matchMedia("(hover: none) and (pointer: coarse)").matches;
}

export const MESSAGE_LONG_PRESS_MS = 500;
export const MESSAGE_LONG_PRESS_MOVE_TOLERANCE = 10;
export const ACTIONS_MENU_VIEWPORT_PADDING = 8;
export const ACTIONS_MENU_ITEM_HEIGHT = 48;
/** جلوگیری از کلیک/لمس ghost بعد از باز شدن منو (موبایل ~300ms) */
export const ACTIONS_MENU_GHOST_CLICK_MS = 450;

/** the dim layer under an open message menu */
export const ACTIONS_MENU_SCRIM_CLASS = "fixed inset-0 z-[10000] bg-black/25 animate-[message-menu-scrim_0.15s_ease-out]";

export function getActionsMenuAnchors(clientX, clientY) {
  if (isMobileMessageInteraction()) {
    return { anchorX: null, anchorY: null };
  }
  return {
    anchorX: typeof clientX === "number" ? clientX : null,
    anchorY: typeof clientY === "number" ? clientY : null,
  };
}

export function getClosedActionsMenuState() {
  return { message: null, rect: null, anchorX: null, anchorY: null };
}

/**
 * Telegram: while a message menu is open the chat dims and only that message stays lit.
 * A still copy of its row is laid over the dimmed chat at the same place.
 */
export function MessageSpotlight({ bubbleEl }) {
  const hostRef = useRef(null);
  const row = bubbleEl?.closest?.(".message-item") || null;
  const [rect, setRect] = useState(() => row?.getBoundingClientRect() ?? null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !row) return undefined;
    const copy = row.cloneNode(true);
    copy.style.margin = "0";
    copy.style.width = "100%";
    copy.removeAttribute("data-message-id");
    host.replaceChildren(copy);
    setRect(row.getBoundingClientRect());
    return () => host.replaceChildren();
  }, [row]);
  if (!row || !rect) return null;
  return (
    <div
      ref={hostRef}
      className="pointer-events-none fixed z-[10001]"
      dir="rtl"
      style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
      aria-hidden
    />
  );
}

/**
 * Telegram: the reaction row sits right above the menu and the two move as one block, below the
 * message if it fits, else above it, else pinned inside the screen over the message. Uses the
 * measured sizes, so neither part can end up off screen; a menu taller than the screen scrolls.
 */
export function computeActionsStackLayout({ anchorX, anchorY, bubbleRect, menuW, menuH, barW, barH, hasBar }) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = ACTIONS_MENU_VIEWPORT_PADDING;
  const gap = 8;
  // Telegram: the reaction row hangs right on top of the menu
  const barGap = 6;
  const topLimit = pad + (window.visualViewport?.offsetTop || 0);
  const bottomLimit = (window.visualViewport ? window.visualViewport.height + window.visualViewport.offsetTop : vh) - pad;
  const barBlock = hasBar ? barH + barGap : 0;
  const maxMenuH = Math.max(120, bottomLimit - topLimit - barBlock);
  const menuHeight = Math.min(menuH, maxMenuH);
  const stackH = barBlock + menuHeight;
  const clampTop = (t) => Math.max(topLimit, Math.min(t, bottomLimit - stackH));

  let stackTop;
  let menuLeft;
  let alignEnd = false;
  if (anchorX != null && anchorY != null) {
    // right-click: the menu at the pointer, the reactions above it
    stackTop = clampTop(anchorY - barBlock);
    menuLeft = Math.max(pad, Math.min(anchorX, vw - pad - menuW));
  } else if (bubbleRect) {
    const below = bubbleRect.bottom + gap;
    const above = bubbleRect.top - gap - stackH;
    if (below + stackH <= bottomLimit) stackTop = below;
    else if (above >= topLimit) stackTop = above;
    else stackTop = clampTop(bottomLimit - stackH);
    // the menu hangs off the side the bubble sits on
    const bubbleOnLeft = bubbleRect.left + bubbleRect.width / 2 < vw / 2;
    alignEnd = !bubbleOnLeft;
    const preferred = bubbleOnLeft ? bubbleRect.left : bubbleRect.right - menuW;
    menuLeft = Math.max(pad, Math.min(preferred, vw - pad - menuW));
  } else {
    stackTop = topLimit;
    menuLeft = pad;
  }

  const menuStyle = {
    position: "fixed",
    top: stackTop + barBlock,
    left: menuLeft,
    right: "auto",
    bottom: "auto",
    maxHeight: maxMenuH,
    overflowY: menuH > maxMenuH ? "auto" : undefined,
  };
  let barStyle = null;
  if (hasBar) {
    // flush with the menu's edge on the bubble's side, like Telegram
    const wanted = alignEnd ? menuLeft + menuW - barW : menuLeft;
    const barLeft = Math.max(pad, Math.min(wanted, vw - pad - barW));
    barStyle = { position: "fixed", top: stackTop, left: barLeft, zIndex: 10003 };
  }
  return { menuStyle, barStyle };
}

/** آیا کلیک/لمس روی این هدف نباید منوی اکشن پیام را باز کند؟ */
export function shouldSkipActionsMenuForEventTarget(target, purpose = "gesture") {
  if (!target?.closest) return false;

  const interactiveSelector = [
    ".image-gallery-download-btn",
    ".attachment-error-retry-btn",
    ".attachment-error-download-btn",
    ".attachment-error-to-text-btn",
    ".time-info-icon",
    ".message-status-failed",
    ".message-feedback__trigger",
    ".forwarded-message__source-link",
    ".forwarded-message__profile-link",
    ".image-gallery-item.is-openable",
    ".video-thumbnail-button",
    ".compact-voice-player",
    ".audio-player-with-actions",
    ".audio-attachment",
    ".doc-card-link",
    ".message-item__quickchat-action-btn",
  ].join(", ");

  if (target.closest(interactiveSelector)) {
    return true;
  }

  if (purpose !== "menu" && target.closest(".message-item__attachments")) {
    return !isMobileMessageInteraction();
  }

  if (
    target.closest(
      "a, button, textarea, input, [role='button'], [role='link']"
    )
  ) {
    return true;
  }

  return false;
}

/** The tap that opened the menu must not also press one of its items. */
export function shieldGhostActivation(e, openedAt) {
  if (Date.now() - openedAt >= ACTIONS_MENU_GHOST_CLICK_MS) {
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  if (typeof e.stopImmediatePropagation === "function") {
    e.stopImmediatePropagation();
  }
}

/** The menu ignores input for the ghost-click window after it opens (or moves). */
export function useActionsMenuInputBlocked(menuState) {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!menuState.message) {
      setBlocked(false);
      return undefined;
    }
    setBlocked(true);
    const timer = window.setTimeout(() => {
      setBlocked(false);
    }, ACTIONS_MENU_GHOST_CLICK_MS);
    return () => window.clearTimeout(timer);
  }, [menuState.message, menuState.anchorX, menuState.anchorY, menuState.rect]);
  return blocked;
}

/** the real size of the open menu and reaction row, before paint: the stack is placed from it */
export function useActionsStackSize(open, menuRef, barRef) {
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    if (!open) {
      setSize(null);
      return;
    }
    const menu = menuRef.current;
    if (!menu) return;
    const bar = barRef.current;
    const next = {
      menuW: menu.offsetWidth,
      menuH: menu.scrollHeight,
      barW: bar?.offsetWidth || 0,
      barH: bar?.offsetHeight || 0,
    };
    setSize((prev) =>
      prev && prev.menuW === next.menuW && prev.menuH === next.menuH && prev.barW === next.barW && prev.barH === next.barH
        ? prev
        : next
    );
  });
  return size;
}

/**
 * While the menu is open: a press outside the bubble, the menu and the reaction row closes it
 * (but not the tap that opened it), and a resize re-measures the bubble.
 */
export function useActionsMenuDismiss({ open, openedAtRef, bubbleRef, menuRef, barRef, onClose, setMenuState }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // دکمهٔ برگشت منو را می‌بندد، نه گفت‌وگو را
  useSheetHistory(!!open, () => onCloseRef.current?.(), "message-menu");
  useEffect(() => {
    if (!open) return undefined;
    const handler = (e) => {
      // the tap that opened the menu still sends its mouse events; they land on the dim layer
      if (Date.now() - openedAtRef.current < ACTIONS_MENU_GHOST_CLICK_MS) return;
      const inBtn = bubbleRef.current?.contains(e.target);
      const inMenu = menuRef.current?.contains(e.target);
      const inReaction = barRef.current?.contains(e.target);
      if (!inBtn && !inMenu && !inReaction) {
        onCloseRef.current?.();
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return undefined;
    const onResize = () => {
      if (bubbleRef.current) {
        const rect = bubbleRef.current.getBoundingClientRect();
        setMenuState((prev) => (prev.message ? { ...prev, rect } : prev));
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}
