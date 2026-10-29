import { useEffect } from "react";

/**
 * TRIAL (dev server only): the identifying bits of a message (span.hami-drm, marked by
 * utils/sensitiveText.js — the patient's name, national code, tracking code…) are drawn by a tiny
 * Widevine-protected video. Android draws protected video on a secure layer, so they read normally
 * on screen while a screenshot shows black boxes there.
 *
 * Chrome on Android shows only ONE protected video at a time (a second one stays black on screen),
 * so the most visible bubble gets one video holding all of its bits, laid under the bubble text.
 * A cover in the bubble colour sits between them with holes only where the bits are, so a
 * screenshot keeps the rest of the bubble readable. If anything fails the plain text stays.
 */
const SHAKA_SRC = "https://cdn.jsdelivr.net/npm/shaka-player@4.11.7/dist/shaka-player.compiled.js";

// the script tag's load event proved unreliable here (Shaka was on the page, the promise never
// settled), so wait for the global itself
async function loadShaka() {
  if (!window.shaka && !document.querySelector(`script[src="${SHAKA_SRC}"]`)) {
    const s = document.createElement("script");
    s.src = SHAKA_SRC;
    document.head.appendChild(s);
  }
  for (let i = 0; i < 150 && !window.shaka?.Player; i++) await new Promise((r) => window.setTimeout(r, 100));
  if (!window.shaka?.Player) throw new Error("shaka did not load");
  if (!window.__hamiShakaPolyfilled) {
    window.shaka.polyfill.installAll();
    window.__hamiShakaPolyfilled = true;
  }
  return window.shaka;
}

// the first painted background behind the text (the bubble), as the video's own background
function bubbleBackground(el) {
  for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
    const bg = window.getComputedStyle(node).backgroundColor;
    if (bg && bg !== "transparent" && !/rgba\(.*,\s*0\)$/.test(bg)) return bg;
  }
  return "#ffffff";
}

// where the span's text sits: its box and its baseline (an empty inline-block's bottom is the baseline)
function measureSpan(span) {
  const rects = span.getClientRects();
  if (rects.length !== 1) return null; // wrapped over two lines: leave it as plain text
  const probe = document.createElement("span");
  probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
  span.prepend(probe);
  const baseline = probe.getBoundingClientRect().bottom;
  probe.remove();
  const r = rects[0];
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, baseline };
}

function visibleArea(el, view) {
  const r = el.getBoundingClientRect();
  const w = Math.min(r.right, view.right) - Math.max(r.left, view.left);
  const h = Math.min(r.bottom, view.bottom) - Math.max(r.top, view.top);
  return w > 0 && h > 0 ? w * h : 0;
}

export function useDrmTextSpans(rootRef, enabled = process.env.NODE_ENV !== "production") {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return undefined;
    if (window.localStorage?.getItem("hamiDrmOff") === "1") return undefined; // testing: the plain text
    let alive = true;
    let active = null; // { bubble, key, player, layers: [video, cover], spans }
    let busy = false;
    let timer = 0;

    const teardown = () => {
      if (!active) return;
      active.player?.destroy();
      active.layers.forEach((n) => n.remove());
      active.spans.forEach((s) => {
        delete s.dataset.drmState;
        delete s.dataset.drmError;
      });
      active.bubble.classList.remove("hami-drm-host");
      active = null;
    };

    const plan = (bubble) => {
      const spans = [...bubble.querySelectorAll("span.hami-drm")];
      const boxes = spans.map((s) => [s, measureSpan(s)]).filter(([, m]) => m);
      if (!boxes.length) return null;
      const br = bubble.getBoundingClientRect();
      const left = Math.floor(Math.min(...boxes.map(([, m]) => m.left)));
      const top = Math.floor(Math.min(...boxes.map(([, m]) => m.top)));
      const w = Math.ceil(Math.max(...boxes.map(([, m]) => m.right))) - left;
      const h = Math.ceil(Math.max(...boxes.map(([, m]) => m.bottom))) - top;
      const cs = window.getComputedStyle(boxes[0][0]);
      const spec = {
        w,
        h,
        fg: cs.color,
        bg: bubbleBackground(bubble),
        size: parseFloat(cs.fontSize) || 14,
        wght: parseInt(cs.fontWeight, 10) || 400,
        scale: Math.min(4, Math.max(1, window.devicePixelRatio || 1)),
        items: boxes.map(([s, m]) => ({ t: s.dataset.drm, x: m.left - left, b: m.baseline - top })),
      };
      const holes = boxes.map(([, m]) => [m.left - left, m.top - top, m.right - m.left, m.bottom - m.top]);
      // the layers are placed inside the bubble, relative to its padding box
      const pos = { left: left - br.left - bubble.clientLeft, top: top - br.top - bubble.clientTop, w, h };
      return { spans: boxes.map(([s]) => s), spec, holes, pos, key: JSON.stringify(spec) };
    };

    const build = async (bubble, p) => {
      const layer = (tag, z) => {
        const n = document.createElement(tag);
        n.className = "hami-drm-layer";
        Object.assign(n.style, {
          left: `${p.pos.left}px`,
          top: `${p.pos.top}px`,
          width: `${p.pos.w}px`,
          height: `${p.pos.h}px`,
          zIndex: String(z),
        });
        return n;
      };
      const video = layer("video", -2);
      Object.assign(video, { muted: true, autoplay: true, loop: true, playsInline: true });
      video.setAttribute("muted", "");
      video.setAttribute("playsinline", "");
      // until the video plays, the cover has no holes: the bubble looks as before
      const cover = layer("div", -1);
      cover.style.background = p.spec.bg;
      bubble.classList.add("hami-drm-host");
      bubble.append(video, cover);
      const me = { bubble, key: p.key, player: null, layers: [video, cover], spans: p.spans };
      active = me;
      p.spans.forEach((s) => (s.dataset.drmState = "loading"));
      try {
        const res = await fetch("/api/hami-trial/drm-text/", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(p.spec),
        });
        if (!res.ok) throw new Error(`drm-text ${res.status}`);
        const { mpd, license } = await res.json();
        const shaka = await loadShaka();
        if (!alive || active !== me) return;
        const player = new shaka.Player();
        me.player = player;
        await player.attach(video);
        // laptop testing: a software-protected key plays (and shows in screenshots) on desktop Chrome
        const sw = window.localStorage?.getItem("hamiDrmSw") === "1";
        player.configure({
          drm: {
            servers: { "com.widevine.alpha": license },
            advanced: { "com.widevine.alpha": { videoRobustness: sw ? "SW_SECURE_CRYPTO" : "HW_SECURE_ALL" } },
          },
        });
        await Promise.race([
          player.load(mpd),
          new Promise((_, reject) => window.setTimeout(() => reject(new Error("drm load timeout")), 15000)),
        ]);
        await video.play().catch(() => {});
        if (!alive || active !== me) return;
        const ring = (x, y, w, h) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
        cover.style.clipPath = `path(evenodd, "${ring(0, 0, p.pos.w, p.pos.h)} ${p.holes.map((r) => ring(...r)).join(" ")}")`;
        p.spans.forEach((s) => (s.dataset.drmState = "on"));
      } catch (err) {
        if (active === me) {
          teardown();
          p.spans.forEach((s) => {
            s.dataset.drmState = "off"; // the plain text stays
            s.dataset.drmError = String(err?.code || err?.message || err).slice(0, 80);
          });
        }
        console.warn("[hami drm trial]", err?.message || err);
      }
    };

    const update = async () => {
      if (!alive || busy) return;
      busy = true;
      try {
        if (active && !active.bubble.isConnected) teardown();
        // read the ref every time: the chat page swaps its element (loading → chat) without re-running this effect
        const root = rootRef.current;
        if (!root) return;
        const view = root.getBoundingClientRect();
        const bubbles = [...new Set([...root.querySelectorAll("span.hami-drm")].map((s) => s.closest(".message-item__bubble")))]
          .filter((b) => b && !b.querySelector('span.hami-drm[data-drm-state="off"]'))
          .map((b) => [b, visibleArea(b, view)])
          .filter(([, a]) => a > 0)
          .sort((a, b) => b[1] - a[1]);
        const best = bubbles[0]?.[0];
        if (!best) return;
        if (active?.bubble === best) {
          // same bubble: rebuild only if its text moved inside it (a resize, a font swap)
          const wasOn = active.spans.every((s) => s.dataset.drmState === "on");
          if (!wasOn) return;
          active.spans.forEach((s) => delete s.dataset.drmState); // measure without the transparent text
          const p = plan(best);
          active.spans.forEach((s) => (s.dataset.drmState = "on"));
          if (!p || p.key === active.key) return;
          teardown();
          build(best, p);
          return;
        }
        const p = plan(best);
        if (!p) return;
        teardown();
        build(best, p);
      } finally {
        busy = false;
      }
    };

    const later = (ms = 300) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(update, ms);
    };
    later(0);
    const mo = new MutationObserver((list) => {
      // our own layers and data attributes do not count
      if (list.some((m) => [...m.addedNodes, ...m.removedNodes].some((n) => !n.classList?.contains("hami-drm-layer")))) later();
    });
    mo.observe(document.body, { childList: true, subtree: true });
    const onScroll = () => later(250);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onScroll);
    document.fonts?.ready?.then(() => later());
    return () => {
      alive = false;
      window.clearTimeout(timer);
      mo.disconnect();
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
      teardown();
      document.querySelectorAll("span.hami-drm[data-drm-state]").forEach((s) => {
        delete s.dataset.drmState;
        delete s.dataset.drmError;
      });
    };
  }, [rootRef, enabled]);
}
