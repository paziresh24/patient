/**
 * Dynamic viewport height for mobile – adapts when keyboard opens/closes.
 * Uses Visual Viewport API and sets CSS variables on document.documentElement.
 *
 * Works with viewport meta `interactive-widget=resizes-content` so layout
 * viewport shrinks on both iOS and Android when the keyboard opens.
 */

import { useState, useEffect, useRef } from "react";

const KEYBOARD_THRESHOLD_PX = 50;

function isMobile() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 768px)").matches;
}

function isIOS() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function readViewportMetrics(fullHeightRef) {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  const layoutHeight = typeof window !== "undefined" ? window.innerHeight : 600;
  const visualHeight = vv?.height ?? layoutHeight;
  const offsetTop = vv?.offsetTop ?? 0;
  const offsetLeft = vv?.offsetLeft ?? 0;

  if (fullHeightRef.current != null) {
    fullHeightRef.current = Math.max(fullHeightRef.current, layoutHeight, visualHeight);
  }

  const fullHeight = fullHeightRef.current ?? layoutHeight;
  const keyboardInset = Math.max(0, fullHeight - layoutHeight);
  // resizes-content: innerHeight is the reliable content area; visualViewport.height
  // can lag or under-report on iOS during keyboard animation.
  const contentHeight = isMobile() ? layoutHeight : visualHeight;

  return {
    layoutHeight,
    visualHeight,
    contentHeight,
    offsetTop,
    offsetLeft,
    keyboardInset,
    isKeyboardOpen: isMobile() && keyboardInset > KEYBOARD_THRESHOLD_PX,
  };
}

function applyViewportCss(metrics) {
  const {
    contentHeight,
    visualHeight,
    offsetTop,
    offsetLeft,
    keyboardInset,
    isKeyboardOpen,
  } = metrics;

  const root = document.documentElement;
  root.style.setProperty("--viewport-height", `${contentHeight}px`);
  root.style.setProperty("--vh", `${contentHeight * 0.01}px`);
  root.style.setProperty("--keyboard-height", `${keyboardInset}px`);
  root.style.setProperty("--keyboard-inset-bottom", `${keyboardInset}px`);
  root.style.setProperty("--visual-viewport-offset-y", `${offsetTop}px`);
  root.style.setProperty("--visual-viewport-offset-x", `${offsetLeft}px`);
  root.classList.toggle("keyboard-visible", isKeyboardOpen);
  document.body.classList.toggle("keyboard-visible", isKeyboardOpen);

  window.dispatchEvent(
    new CustomEvent("hami:keyboard-viewport", {
      detail: {
        open: isKeyboardOpen,
        height: contentHeight,
        visualHeight,
        keyboardInset,
        offsetTop,
      },
    })
  );
}

function resetDocumentScroll() {
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

export function useViewportHeight() {
  const fullHeightRef = useRef(
    typeof window !== "undefined"
      ? Math.max(window.innerHeight, window.visualViewport?.height ?? 0)
      : 600
  );
  const [viewportHeight, setViewportHeight] = useState(
    () => readViewportMetrics(fullHeightRef).contentHeight
  );
  const rafRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    if (isIOS()) {
      document.documentElement.classList.add("ios");
    }

    const scheduleUpdate = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const metrics = readViewportMetrics(fullHeightRef);
        setViewportHeight(metrics.contentHeight);
        applyViewportCss(metrics);

        // Android only: reset document scroll when visual viewport pans
        if (!isIOS() && metrics.isKeyboardOpen && metrics.offsetTop > 0) {
          resetDocumentScroll();
        }
      });
    };

    // Android: lock document scroll. iOS: allow Safari to pan the visual viewport.
    const preventDocumentScroll = () => {
      if (!isMobile() || isIOS()) return;
      const { isKeyboardOpen, offsetTop } = readViewportMetrics(fullHeightRef);
      if (!isKeyboardOpen) return;
      const sy = window.scrollY ?? window.pageYOffset ?? 0;
      if (sy !== 0 || offsetTop > 0) {
        resetDocumentScroll();
      }
    };

    const handleOrientationChange = () => {
      fullHeightRef.current = Math.max(
        window.innerHeight,
        window.visualViewport?.height ?? 0
      );
      scheduleUpdate();
      setTimeout(scheduleUpdate, 100);
    };

    const handleFocusOut = (event) => {
      const next = event.relatedTarget;
      if (next && (next.tagName === "INPUT" || next.tagName === "TEXTAREA")) return;
      setTimeout(() => {
        const active = document.activeElement;
        if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
          return;
        }
        fullHeightRef.current = Math.max(
          window.innerHeight,
          window.visualViewport?.height ?? 0
        );
        scheduleUpdate();
      }, 120);
    };

    scheduleUpdate();

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", scheduleUpdate);
      vv.addEventListener("scroll", scheduleUpdate);
    }
    window.addEventListener("resize", scheduleUpdate);
    window.addEventListener("orientationchange", handleOrientationChange);
    window.addEventListener("scroll", preventDocumentScroll, { passive: true });
    document.addEventListener("focusout", handleFocusOut, true);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      vv?.removeEventListener("resize", scheduleUpdate);
      vv?.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("orientationchange", handleOrientationChange);
      window.removeEventListener("scroll", preventDocumentScroll);
      document.removeEventListener("focusout", handleFocusOut, true);
      document.documentElement.classList.remove("keyboard-visible");
      document.body.classList.remove("keyboard-visible");
    };
  }, []);

  return viewportHeight;
}
