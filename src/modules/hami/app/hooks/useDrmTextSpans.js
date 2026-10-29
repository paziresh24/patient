import { useEffect } from "react";

/**
 * TRIAL (dev server only): a national code in a message (span.hami-drm, marked by
 * utils/sensitiveText.js) is drawn by a tiny Widevine-protected video. Android draws protected
 * video on a secure layer, so the number reads normally on screen while a screenshot shows a black
 * box. If anything fails (no DRM, no license, too many players) the plain text stays.
 */
const MAX_PLAYERS = 2; // phones only run a few secure decoders at once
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

export function useDrmTextSpans(rootRef, enabled = process.env.NODE_ENV !== "production") {
  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root || typeof window === "undefined") return undefined;
    const players = new Map();
    let alive = true;

    const upgrade = async (span) => {
      span.dataset.drmState = "loading";
      try {
        span.dataset.drmStage = "api";
        const res = await fetch(`/api/hami-trial/drm-text/?t=${encodeURIComponent(span.dataset.drm)}`);
        if (!res.ok) throw new Error(`drm-text ${res.status}`);
        const { mpd, license } = await res.json();
        span.dataset.drmStage = "shaka";
        const shaka = await loadShaka();
        if (!alive || !span.isConnected) return; // cleanup already handed the span back
        const video = document.createElement("video");
        Object.assign(video, { muted: true, autoplay: true, loop: true, playsInline: true });
        video.setAttribute("muted", "");
        video.setAttribute("playsinline", "");
        video.className = "hami-drm-video";
        // protected playback only starts on a video that is in the page: add it (hidden) first
        span.appendChild(video);
        const player = new shaka.Player();
        span.dataset.drmStage = "attach";
        await player.attach(video);
        player.configure({
          drm: {
            servers: { "com.widevine.alpha": license },
            advanced: { "com.widevine.alpha": { videoRobustness: "HW_SECURE_ALL" } },
          },
        });
        players.set(span, player);
        span.dataset.drmStage = "load";
        await Promise.race([
          player.load(mpd),
          new Promise((_, reject) => window.setTimeout(() => reject(new Error("drm load timeout")), 15000)),
        ]);
        if (!alive || !span.isConnected) return;
        span.dataset.drmState = "on";
        await video.play().catch(() => {});
      } catch (err) {
        span.dataset.drmState = "off"; // the plain number stays
        span.dataset.drmError = String(err?.code || err?.message || err).slice(0, 80);
        span.querySelector("video.hami-drm-video")?.remove();
        console.warn("[hami drm trial]", err?.message || err);
      }
    };

    const scan = () => {
      for (const [span, player] of players) {
        if (!span.isConnected) {
          player.destroy();
          players.delete(span);
        }
      }
      const busy = players.size + root.querySelectorAll('span.hami-drm[data-drm-state="loading"]').length;
      const fresh = [...root.querySelectorAll("span.hami-drm:not([data-drm-state])")];
      fresh.slice(0, Math.max(0, MAX_PLAYERS - busy)).forEach(upgrade);
    };

    scan();
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      alive = false;
      mo.disconnect();
      players.forEach((p) => p.destroy());
      // hand every span this run touched back untouched, so the next run (StrictMode's effect
      // replay, or a re-mount) starts them again instead of skipping them as «loading»
      root.querySelectorAll("span.hami-drm[data-drm-state]").forEach((span) => {
        span.querySelector("video.hami-drm-video")?.remove();
        delete span.dataset.drmState;
        delete span.dataset.drmStage;
      });
    };
  }, [rootRef, enabled]);
}
