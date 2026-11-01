import { useEffect } from "react";
import { encryptSample, hex, initSegment, mediaSegment } from "../utils/drmLive/mp4";

/**
 * TRIAL (dev server only): screenshot-proof identity bits in the chat.
 *
 * The identifying bits — span.hami-drm in messages (utils/sensitiveText.js: the patient's name,
 * national code, long numbers) and the header's name ([data-drm-header]) — are drawn by ONE
 * Widevine-protected video that this hook makes live in the browser: canvas → WebCodecs H.264 →
 * CENC (AES-CTR) → fragmented MP4 → MSE. Android shows protected video on a secure layer, so the
 * bits read normally on screen and come out black in a screenshot. Chrome on Android shows only
 * one protected video at a time, hence one video for every bit.
 *
 * The video lies under the message list (inside it, so it scrolls with the bubbles — no lag) and
 * covers a window two screens tall around what is on screen. The painted layers above it (each
 * bubble's background, the header pill) get holes exactly where the bits are; the bits' own text
 * turns transparent. A new frame is made only when the layout changes or the screen nears the
 * window's edge; each frame also keeps the bits' picture for the video's previous place, so the
 * moment the video moves never shows a wrong or empty hole. The header's name is drawn for one
 * scroll position: while the list moves it is plain text, and the video takes it back when it stops.
 *
 * Until the first picture is up the bits are only pale boxes (data-drm-pending), so no screenshot
 * catches them plain. The key, the DRM access and the license outlive a chat: only the first chat
 * of a page pays for them. Anything missing (no hardware DRM, no WebCodecs, a failure) shows the
 * plain text.
 */
const FPS = 30;
const BITRATE = 10_000_000;
const PENDING_CAP_MS = 8000;
const LICENSE = "https://cwip-shaka-proxy.appspot.com/no_auth";
const BITS = ".message-item__bubble span.hami-drm, [data-drm-header]";
const PAD = 4;

const toFa = (t) => t.replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const ring = (x, y, w, h) => `M${x.toFixed(2)} ${y.toFixed(2)}H${(x + w).toFixed(2)}V${(y + h).toFixed(2)}H${x.toFixed(2)}Z`;
const clipOf = (w, h, list) => `path(evenodd, "${ring(0, 0, w, h)} ${list.map((r) => ring(...r)).join(" ")}")`;
const patch = (it, top) => [it.x - PAD, it.y - top - PAD, it.w + 2 * PAD, it.h + 2 * PAD];
const hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
const painted = (c) => c && c !== "transparent" && !/rgba\(.*,\s*0\)$/.test(c);

// kept across chats: a new chat only encodes its own picture
let keyData = null;
let keysReady = null; // { keys, licensed }
let detaching = Promise.resolve();

const loadKey = () => {
  keyData ??= fetch("/api/hami-trial/drm-key/")
    .then((r) => r.json())
    .catch((e) => {
      keyData = null;
      throw e;
    });
  return keyData;
};
const loadKeys = (codec, robustness) => {
  keysReady ??= navigator
    .requestMediaKeySystemAccess("com.widevine.alpha", [
      { initDataTypes: ["cenc"], videoCapabilities: [{ contentType: `video/mp4; codecs="${codec}"`, robustness }] },
    ])
    .then((access) => access.createMediaKeys())
    .then((keys) => ({ keys, session: null }))
    .catch((e) => {
      keysReady = null;
      throw e;
    });
  return keysReady;
};

function baselineOf(el) {
  const probe = document.createElement("span");
  probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
  el.prepend(probe);
  const b = probe.getBoundingClientRect().bottom;
  probe.remove();
  return b;
}

export function useDrmLiveLayer(rootRef, enabled = process.env.NODE_ENV !== "production") {
  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root || typeof window === "undefined") return undefined;
    if (window.localStorage?.getItem("hamiDrmOff") === "1") return undefined; // testing: plain text
    if (!window.VideoEncoder || !window.MediaSource || !navigator.requestMediaKeySystemAccess) return undefined;
    const SW = window.localStorage?.getItem("hamiDrmSw") === "1"; // testing: software DRM (screenshots show it)

    let alive = true;
    const cleanups = [];
    const showPlain = () => {
      delete root.dataset.drmPending;
    };
    root.dataset.drmPending = "";
    const pendingTimer = window.setTimeout(showPlain, PENDING_CAP_MS);
    const holders = new Map(); // painted layer above the video → { bg: inserted div, restore }
    const colorOf = new WeakMap(); // a bit's colour, read before its text turned transparent
    const cutRows = new Set(); // message rows cut under the header's name
    const stats = { frames: 0, reveals: [] };
    window.__hamiDrmLive = stats;

    // ---- the painted layers above the video get their background on a holed child div ----
    const holderOf = (el) => {
      // from the parent: the waiting pale box is the bit's own background, not a layer to cut through
      for (let n = el.parentElement; n && n !== root; n = n.parentElement) {
        if (n.classList.contains("message-item__bubble") || n.dataset.drmBg) return n; // (ours is transparent now)
        if (painted(getComputedStyle(n).backgroundColor)) return n;
      }
      return null;
    };
    const prepareHolder = (h) => {
      if (holders.has(h)) return holders.get(h);
      const cs = getComputedStyle(h);
      // its own colour, kept on the element: a run that ends before another starts must not leave
      // the next one reading our transparent background
      const color = h.dataset.drmBg || cs.backgroundColor;
      h.dataset.drmBg = color;
      const bg = document.createElement("div");
      bg.className = "hami-drm-bg";
      bg.style.background = color;
      const prev = { background: h.style.background, position: h.style.position, isolation: h.style.isolation };
      h.style.background = "transparent";
      if (cs.position === "static") h.style.position = "relative";
      h.style.isolation = "isolate";
      h.prepend(bg);
      const rec = {
        bg,
        color,
        restore: () => {
          bg.remove();
          delete h.dataset.drmBg;
          Object.assign(h.style, prev);
          h.style.clipPath = "";
        },
      };
      holders.set(h, rec);
      return rec;
    };

    const setState = (el, s) => {
      if (s) el.dataset.drmLive = s;
      else delete el.dataset.drmLive;
    };

    let sessionNo = 0;
    const start = async () => {
      const my = ++sessionNo;
      const live = () => alive && my === sessionNo; // a failed session's late steps do nothing
      // whatever this session changes on the page goes back when it ends (failure, retry, unmount)
      cleanups.push(() => root.querySelectorAll("[data-drm-live]").forEach((el) => setState(el, null)));
      cleanups.push(() => {
        holders.forEach((r) => r.restore());
        holders.clear();
      });
      cleanups.push(() => {
        cutRows.forEach((r) => (r.style.clipPath = ""));
        cutRows.clear();
      });
      cleanups.push(() => root.querySelector(".chat-page__top-overlay")?.style.removeProperty("--hami-drm-holes"));
      const list = root.querySelector(".chat-page__list");
      if (!list) throw new Error("no message list");
      await document.fonts?.ready;

      const k = await loadKey();
      const keyId = hex(k.keyId);
      const pssh = Uint8Array.from(atob(k.pssh), (c) => c.charCodeAt(0));
      const cryptoKey = await crypto.subtle.importKey("raw", hex(k.key), "AES-CTR", false, ["encrypt"]);

      const dpr = window.devicePixelRatio || 1;
      const lr = list.getBoundingClientRect();
      const W = Math.round((list.clientWidth * dpr) / 2) * 2;
      const H = Math.min(4096, Math.round((2 * lr.height * dpr) / 2) * 2); // the window: two screens
      const winH = H / dpr;

      let CODEC = null;
      for (const c of ["avc1.640034", "avc1.640033", "avc1.4d0033"]) {
        const ok = await window.VideoEncoder.isConfigSupported({ codec: c, width: W, height: H, bitrate: BITRATE, avc: { format: "avc" } }).catch(() => ({}));
        if (ok.supported && window.MediaSource.isTypeSupported(`video/mp4; codecs="${c}"`)) {
          CODEC = c;
          break;
        }
      }
      if (!CODEC) throw new Error(`no H.264 encoder for ${W}x${H}`);
      const shared = await loadKeys(CODEC, SW ? "SW_SECURE_CRYPTO" : "HW_SECURE_ALL");
      if (!live()) return;

      // the video: inside the scroller (it scrolls with the bubbles), under all of its content
      const video = document.createElement("video");
      video.className = "hami-drm-live";
      Object.assign(video, { muted: true, playsInline: true });
      video.setAttribute("muted", "");
      video.setAttribute("playsinline", "");
      Object.assign(video.style, { width: `${W / dpr}px`, height: `${winH}px` });
      const mlPrev = { position: list.style.position, isolation: list.style.isolation };
      if (getComputedStyle(list).position === "static") list.style.position = "relative";
      list.style.isolation = "isolate";
      // the chat's ground over the video, with holes only at the bits: a screenshot keeps the
      // chat's own background and shows black just there
      const ground = document.createElement("div");
      ground.className = "hami-drm-ground";
      ground.style.background = getComputedStyle(root).backgroundColor;
      // both sit in a frame exactly as tall as the messages, clipping them: the video (two screens
      // tall) must not make the list scroll further than its content
      const wrap = document.createElement("div");
      wrap.className = "hami-drm-wrap";
      wrap.append(video, ground);
      list.prepend(wrap);
      const contentHeight = () => {
        let h = 0;
        for (const c of list.children) if (c !== wrap) h = Math.max(h, c.offsetTop + c.offsetHeight);
        return Math.max(list.clientHeight, h + (parseFloat(getComputedStyle(list).paddingBottom) || 0));
      };
      const fitWrap = () => {
        const h = contentHeight();
        if (wrap.offsetHeight !== Math.round(h)) wrap.style.height = `${h}px`;
        return h;
      };
      fitWrap();
      cleanups.push(() => {
        wrap.remove();
        Object.assign(list.style, mlPrev);
      });

      await detaching; // the last chat's video must let go of the keys first
      await video.setMediaKeys(shared.keys);
      const onEncrypted = async (e) => {
        if (shared.session) return; // licensed by an earlier chat
        const session = shared.keys.createSession();
        shared.session = session;
        session.addEventListener("message", async (m) => {
          const res = await fetch(LICENSE, { method: "POST", body: m.message });
          await session.update(await res.arrayBuffer());
        });
        await session.generateRequest(e.initDataType, e.initData);
      };
      video.addEventListener("encrypted", onEncrypted, { once: true });
      video.addEventListener("error", () => fail(new Error(`video ${video.error?.message || video.error?.code}`)), { once: true });

      const ms = new window.MediaSource();
      video.src = URL.createObjectURL(ms);
      await new Promise((r) => ms.addEventListener("sourceopen", r, { once: true }));
      if (!live()) return;
      const sb = ms.addSourceBuffer(`video/mp4; codecs="${CODEC}"`);
      const sbDone = () => (sb.updating ? new Promise((r) => sb.addEventListener("updateend", r, { once: true })) : Promise.resolve());
      const append = async (b) => {
        await sbDone();
        if (!live() || ms.readyState !== "open") return;
        sb.appendBuffer(b);
        await sbDone();
      };

      const canvas = new OffscreenCanvas(W, H);
      const ctx = canvas.getContext("2d");
      let avcC = null;
      let pendingResolve = null;
      const encoder = new window.VideoEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig?.description && !avcC) avcC = new Uint8Array(meta.decoderConfig.description);
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          pendingResolve?.(data);
        },
        error: (e) => console.warn("[hami drm live] encoder", e.message),
      });
      encoder.configure({ codec: CODEC, width: W, height: H, bitrate: BITRATE, framerate: FPS, avc: { format: "avc" }, latencyMode: "realtime" });
      cleanups.push(() => {
        try {
          encoder.close();
        } catch {
          /* already closed */
        }
      });

      // ---- the layout of one frame: every bit in the window, in message-list coordinates ----
      // content coordinates of the scroller: what the video's own position is measured in
      const origin = () => {
        const r = list.getBoundingClientRect();
        return { left: r.left + list.clientLeft - list.scrollLeft, top: r.top + list.clientTop - list.scrollTop };
      };
      const plan = (winTop) => {
        const mr = origin();
        const items = [];
        for (const el of root.querySelectorAll(BITS)) {
          const rects = el.getClientRects();
          if (rects.length !== 1) continue; // wrapped over two lines: stays plain (blurs on hide)
          const r = rects[0];
          if (!r.width || !r.height) continue;
          const inHeader = el.hasAttribute("data-drm-header");
          const y = r.top - mr.top;
          if (!inHeader && (y + r.height < winTop || y > winTop + winH)) continue;
          const holder = holderOf(el);
          if (!holder) continue;
          if (el.dataset.drmLive !== "on") colorOf.set(el, getComputedStyle(el).color);
          const cs = getComputedStyle(el);
          items.push({ el, inHeader, holder, x: r.left - mr.left, y, w: r.width, h: r.height, font: `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, text: el.textContent });
        }
        const key = items.map((i) => `${i.text}@${i.x.toFixed(1)},${i.y.toFixed(1)},${i.w.toFixed(1)}`).join("|");
        return { winTop, items, key, scrollTop: list.scrollTop };
      };
      // the rest is measured only for a frame that will be drawn
      const complete = (L) => {
        const mr = origin();
        for (const it of L.items) {
          const rec = prepareHolder(it.holder);
          const hr = it.holder.getBoundingClientRect();
          it.rel = [it.x + mr.left - hr.left, it.y + mr.top - hr.top, it.w, it.h];
          it.bgColor = rec.color;
          it.fg = colorOf.get(it.el) || "#171717";
          it.base = baselineOf(it.el) - mr.top;
        }
        // rows (bubbles, date chips…) that slide under the header's name at this scroll position:
        // cut through them there, or their own text would show through the header's hole
        L.under = new Map();
        for (const it of L.items.filter((i) => i.inHeader)) {
          const sy = it.y + mr.top;
          for (const b of list.children) {
            if (b === wrap) continue;
            const br = b.getBoundingClientRect();
            const sx = it.x + mr.left;
            if (br.right <= sx || br.left >= sx + it.w || br.bottom <= sy || br.top >= sy + it.h) continue;
            if (!L.under.has(b)) L.under.set(b, []);
            L.under.get(b).push([sx - br.left, sy - br.top, it.w, it.h]);
          }
        }
        return L;
      };

      const groundColor = getComputedStyle(root).backgroundColor || "#efeff4";
      const draw = (L, prevL) => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = groundColor; // between bubbles the video shows the chat's own ground
        ctx.fillRect(0, 0, W, H);
        const heads = L.items.filter((it) => it.inHeader).map((it) => patch(it, L.winTop));
        for (const it of L.items) it.hidden = !it.inHeader && heads.some((h) => hit(h, patch(it, L.winTop)));
        L.items.sort((a, b) => a.inHeader - b.inHeader); // the header's name last, on top
        const primary = L.items.map((it) => patch(it, L.winTop));
        const passes = [[L.winTop, L.items]];
        L.clashes = [];
        if (prevL && Math.abs(prevL.winTop - L.winTop) > 0.5) {
          const old = prevL.items.filter((it) => !it.inHeader && !it.hidden);
          const copies = old.filter((it) => !primary.some((p) => hit(p, patch(it, prevL.winTop))));
          L.clashes = old.filter((it) => !copies.includes(it));
          passes.unshift([prevL.winTop, copies]);
        }
        for (const [top, items] of passes) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, -top * dpr);
          for (const it of items) {
            ctx.save();
            ctx.fillStyle = it.bgColor;
            ctx.fillRect(it.x - PAD, it.y - PAD, it.w + 2 * PAD, it.h + 2 * PAD);
            ctx.beginPath();
            ctx.rect(it.x, it.y - PAD, it.w, it.h + 2 * PAD); // a truncated header name stays in its box
            ctx.clip();
            ctx.fillStyle = it.fg;
            ctx.font = it.font;
            const rtl = /[؀-ۿ]/.test(it.text);
            ctx.direction = rtl ? "rtl" : "ltr";
            ctx.textAlign = rtl ? "right" : "left";
            ctx.textBaseline = "alphabetic";
            ctx.fillText(toFa(it.text), rtl ? it.x + it.w : it.x, it.base);
            ctx.restore();
          }
        }
      };

      // ---- holes for the frame on screen; the header's only at the frame's scroll position ----
      let headerShown = false;
      const applyHoles = (L, headerOn) => {
        headerShown = headerOn;
        const own = new Map();
        for (const it of L.items) {
          if ((it.inHeader && !headerOn) || it.hidden) continue;
          if (!own.has(it.holder)) own.set(it.holder, []);
          own.get(it.holder).push(it.rel);
        }
        for (const [h, rec] of holders) {
          const list2 = own.get(h);
          rec.bg.style.clipPath = list2 ? clipOf(h.offsetWidth, h.offsetHeight, list2) : "";
        }
        const gh = fitWrap();
        ground.style.height = `${gh}px`;
        const groundHoles = L.items.filter((i) => (headerOn || !i.inHeader) && !i.hidden).map((i) => [i.x, i.y, i.w, i.h]);
        ground.style.clipPath = groundHoles.length ? clipOf(list.clientWidth, gh, groundHoles) : "";
        // the fade under the header (a ::before gradient) is painted above the video too
        const fade = root.querySelector(".chat-page__top-overlay");
        if (fade) {
          const fr = fade.getBoundingClientRect();
          const o = origin();
          const heads = headerOn ? L.items.filter((i) => i.inHeader && !i.hidden) : [];
          if (heads.length) fade.style.setProperty("--hami-drm-holes", clipOf(fr.width, fr.height, heads.map((i) => [i.x + o.left - fr.left, i.y + o.top - fr.top, i.w, i.h])));
          else fade.style.removeProperty("--hami-drm-holes");
        }
        for (const row of cutRows) if (!headerOn || !L.under?.has(row)) row.style.clipPath = "";
        cutRows.clear();
        if (headerOn && L.under) {
          for (const [row, u] of L.under) {
            row.style.clipPath = clipOf(row.offsetWidth, row.offsetHeight, u);
            cutRows.add(row);
          }
        }
        window.clearTimeout(pendingTimer);
        showPlain();
        const on = new Set(L.items.filter((i) => (headerOn || !i.inHeader) && !i.hidden).map((i) => i.el));
        // a bit the video does not draw right now (not ready yet, outside the window, the header's
        // name while the list moves) is just plain text: the switch either way is invisible
        for (const el of root.querySelectorAll(BITS)) setState(el, on.has(el) ? "on" : null);
      };

      const DUR = Math.round(90000 / FPS);
      let nextTime = 0;
      let lastSample = null;
      let shownL = null;
      let pendingL = null;
      let placedL = null;
      let placing = false;
      let busy = false;
      let initDone = false;
      let lastScrollAt = 0;
      let lastScrollTop = list.scrollTop;
      let velocity = 0;
      let tickNo = 0;
      // the layout is read only after something could have moved it: reading it on a timer forced
      // a reflow of every message several times a second
      let dirty = true;
      const markDirty = () => {
        dirty = true;
      };
      const contentObserver = new MutationObserver(markDirty);
      contentObserver.observe(list, { childList: true, subtree: true, characterData: true });
      const sizeObserver = new ResizeObserver(markDirty);
      sizeObserver.observe(list);
      if (list.firstElementChild) sizeObserver.observe(list.firstElementChild);
      cleanups.push(() => {
        contentObserver.disconnect();
        sizeObserver.disconnect();
      });

      const encodeLayout = async (L) => {
        const a = performance.now();
        draw(complete(L), placedL);
        if (L.clashes.length && placedL) {
          L.clashes.forEach((it) => (it.hidden = true)); // its old picture could not be kept: close it first
          applyHoles(placedL, false);
        }
        const t = nextTime;
        const frame = new window.VideoFrame(canvas, { timestamp: Math.round((t / 90) * 1000) });
        const got = new Promise((r) => (pendingResolve = r));
        encoder.encode(frame, { keyFrame: true });
        frame.close();
        const data = await got;
        if (!live()) return;
        if (!initDone) {
          await append(initSegment({ w: W, h: H, avcC, keyId, pssh }));
          initDone = true;
        }
        lastSample = await encryptSample(cryptoKey, data);
        await append(mediaSegment({ ...lastSample, time: t, dur: DUR, key: true }));
        nextTime = t + DUR;
        L.time = t;
        L.madeAt = a;
        pendingL = L;
        stats.frames++;
      };

      const viewTop = () => list.scrollTop;
      const targetWindow = () => {
        const vh = list.clientHeight;
        const ahead = Math.max(-vh * 0.45, Math.min(vh * 0.45, velocity * 400));
        const maxTop = Math.max(0, fitWrap() - winH);
        return Math.max(0, Math.min(maxTop, Math.round(viewTop() + vh / 2 - winH / 2 + ahead)));
      };
      const nearEdge = (L) => {
        const vh = list.clientHeight;
        const v = viewTop();
        return (v < L.winTop + vh * 0.2 || v + vh > L.winTop + winH - vh * 0.2) && Math.abs(targetWindow() - L.winTop) > vh * 0.1;
      };

      // only a frame the video reports as PRESENTED counts: going by currentTime alone opened the
      // holes on the very first frame before anything was on screen (a second of empty boxes)
      const reveal = (mediaTime) => {
        if (!pendingL || mediaTime * 90000 + 1 < pendingL.time) return;
        const L = pendingL;
        pendingL = null;
        shownL = L;
        placing = true;
        // move the video and open the new holes well after the frame is up: until then the
        // frame's copies keep every open hole right at the old place
        window.setTimeout(() => {
          placing = false;
          if (!live() || shownL !== L) return;
          video.style.transform = `translateY(${L.winTop}px)`;
          placedL = L;
          const still = performance.now() - lastScrollAt > 120;
          applyHoles(L, still && Math.abs(list.scrollTop - L.scrollTop) < 0.5);
          stats.reveals.push(Math.round(performance.now() - L.madeAt));
        }, 120);
      };
      if (video.requestVideoFrameCallback) {
        const onFrame = (_, meta) => {
          if (!live()) return;
          reveal(meta.mediaTime);
          video.requestVideoFrameCallback(onFrame);
        };
        video.requestVideoFrameCallback(onFrame);
      }

      const tick = async () => {
        if (busy || !live()) return;
        busy = true;
        tickNo++;
        try {
          if (dirty && tickNo % 6 === 0) fitWrap(); // new messages, images that loaded
          const still = performance.now() - lastScrollAt > 120;
          let want = null;
          if (!shownL && !pendingL) want = targetWindow();
          else if (!pendingL && !placing && (!still || (dirty && tickNo % 3 === 0))) {
            const L = shownL;
            if (nearEdge(L)) want = targetWindow();
            else if (still) {
              dirty = false;
              if (plan(L.winTop).key !== L.key || Math.abs(list.scrollTop - L.scrollTop) >= 0.5) want = targetWindow();
            }
          }
          // the frame came up while the list was still moving: nothing else would give the header back
          if (want === null && still && !headerShown && !pendingL && !placing && placedL === shownL && placedL && Math.abs(list.scrollTop - placedL.scrollTop) < 0.5) applyHoles(placedL, true);
          if (want !== null) await encodeLayout(plan(want));
          else if (lastSample && nextTime / 90000 - video.currentTime < 0.25) {
            // keep the stream going with copies of the last picture (below ~0.2s queued it stalls)
            await append(mediaSegment({ ...lastSample, time: nextTime, dur: DUR, key: true }));
            nextTime += DUR;
          }
          if (video.paused && video.readyState >= 2) video.play().catch(() => {});
          // no frame callbacks (old browsers): wait until the picture is past the frame and playing
          if (!video.requestVideoFrameCallback && video.readyState >= 3 && video.currentTime * 90000 > (pendingL?.time ?? Infinity) + DUR) reveal(video.currentTime);
        } catch (e) {
          console.warn("[hami drm live]", e?.message || e);
        } finally {
          busy = false;
        }
      };
      const timer = window.setInterval(tick, 1000 / FPS);
      cleanups.push(() => window.clearInterval(timer));

      const onScroll = () => {
        const now = performance.now();
        const dt = now - lastScrollAt;
        const st = list.scrollTop;
        velocity = dt > 0 && dt < 200 ? 0.7 * velocity + 0.3 * ((st - lastScrollTop) / dt) : 0;
        lastScrollAt = now;
        lastScrollTop = st;
        dirty = true;
        if (!placedL) return;
        // the header's name was drawn for one scroll position: plain text the moment the list moves
        if (Math.abs(st - placedL.scrollTop) >= 0.5 && placedL.items.some((i) => i.inHeader && i.el.dataset.drmLive === "on")) {
          applyHoles(placedL, false);
        }
      };
      list.addEventListener("scroll", onScroll, { passive: true });
      cleanups.push(() => list.removeEventListener("scroll", onScroll));
      cleanups.push(() => {
        try {
          if (ms.readyState === "open") ms.endOfStream();
        } catch {
          /* closing anyway */
        }
        URL.revokeObjectURL(video.src);
        // let go of the secure decoder now, not at garbage collection: the next chat needs it
        video.pause();
        video.removeAttribute("src");
        video.load();
        detaching = video.setMediaKeys(null).catch(() => {});
      });
    };

    // a failure puts the plain text back at once, then tries again a little later (twice at most)
    let attempts = 0;
    let retryTimer = 0;
    const fail = (e) => {
      console.warn("[hami drm live] off:", e?.message || e);
      stats.error = String(e?.message || e);
      sessionNo++; // the failed session's pending steps stop
      cleanups.splice(0).reverse().forEach((fn) => fn());
      if (alive && ++attempts <= 2) retryTimer = window.setTimeout(() => start().catch(fail), 1500 * attempts);
      else showPlain();
    };
    start().catch(fail);
    return () => {
      alive = false;
      window.clearTimeout(retryTimer);
      window.clearTimeout(pendingTimer);
      showPlain();
      cleanups.splice(0).reverse().forEach((fn) => fn());
    };
  }, [rootRef, enabled]);
}
