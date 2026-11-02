// برش و تغییر کیفیت ویدیو سمت کاربر، بدون کتابخانه
// ویدیو روی canvas کشیده و هم‌زمان با صدایش با MediaRecorder ضبط می‌شود (هم‌زمان با پخش، یعنی به اندازه‌ی طول بازه)

export const QUALITIES = [
  { id: "480", label: "۴۸۰", height: 480, vbps: 1_000_000 },
  { id: "720", label: "۷۲۰", height: 720, vbps: 2_500_000 },
  { id: "orig", label: "اصلی", height: null, vbps: null },
];
const AUDIO_BPS = 128_000;

function pickMime() {
  if (typeof MediaRecorder === "undefined") return null;
  const list = [
    "video/mp4;codecs=avc1,mp4a",
    "video/mp4",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
  ];
  return list.find((m) => {
    try {
      return MediaRecorder.isTypeSupported(m);
    } catch {
      return false;
    }
  }) || null;
}

/** آیا این مرورگر می‌تواند ویدیو را دوباره بسازد؟ */
export function canReencodeVideo() {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return false;
  if (typeof HTMLCanvasElement === "undefined" || !HTMLCanvasElement.prototype.captureStream) return false;
  return !!pickMime();
}

/** حجم تقریبی خروجی به بایت */
export function estimateVideoSize({ fileSize, duration, start, end, quality, srcHeight }) {
  const len = Math.max(0, end - start);
  if (!duration) return fileSize;
  const proportional = fileSize * (len / duration);
  const q = QUALITIES.find((x) => x.id === quality);
  if (!q || !q.vbps || (srcHeight && srcHeight <= q.height)) return proportional;
  const est = ((q.vbps + AUDIO_BPS) * len) / 8;
  return Math.min(est, proportional);
}

export function formatMb(bytes) {
  const mb = bytes / (1024 * 1024);
  if (mb < 0.95) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("fa-IR")} کیلوبایت`;
  const digits = mb < 10 ? 1 : 0;
  return `${mb.toLocaleString("fa-IR", { maximumFractionDigits: digits, minimumFractionDigits: 0 })} مگابایت`;
}

export function formatClock(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  return `${m.toLocaleString("fa-IR")}:${String(s % 60).padStart(2, "0").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d])}`;
}

function waitEvent(el, name, signal) {
  return new Promise((resolve, reject) => {
    const done = () => {
      el.removeEventListener(name, done);
      el.removeEventListener("error", fail);
      resolve();
    };
    const fail = () => {
      el.removeEventListener(name, done);
      el.removeEventListener("error", fail);
      reject(new Error("video error"));
    };
    el.addEventListener(name, done);
    el.addEventListener("error", fail);
    signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
  });
}

export class VideoEncodeAbortedError extends Error {
  constructor() {
    super("لغو شد");
    this.name = "AbortError";
  }
}

/**
 * بازه‌ی [start, end] را با ارتفاع height (null یعنی اندازه‌ی اصلی) دوباره می‌سازد.
 * باید از داخل رویداد کلیک صدا زده شود تا AudioContext اجازه‌ی شروع داشته باشد.
 */
export async function reencodeVideo(file, { start, end, height, vbps, onProgress, signal }) {
  const mime = pickMime();
  if (!mime) throw new Error("unsupported");

  // پیش از هر await، تا در iOS هم بدون خطای اجازه‌ی پخش بسازد
  let audioCtx = null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  } catch {
    audioCtx = null;
  }

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  let recorder = null;
  let rafId = 0;
  let stream = null;
  const cleanup = () => {
    cancelAnimationFrame(rafId);
    try {
      video.pause();
    } catch {
      /* ignore */
    }
    stream?.getTracks().forEach((t) => t.stop());
    audioCtx?.close?.().catch(() => {});
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  };

  try {
    if (video.readyState < 1) await waitEvent(video, "loadedmetadata", signal);
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 360;
    const th = height && height < vh ? height : vh;
    // کدگذارها اندازه‌ی زوج می‌خواهند
    const outH = Math.max(2, Math.round(th / 2) * 2);
    const outW = Math.max(2, Math.round((vw * outH) / vh / 2) * 2);

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    const canvasStream = canvas.captureStream(30);
    const tracks = [...canvasStream.getVideoTracks()];

    // صدا: اول از WebAudio (بی‌صدا برای کاربر)، وگرنه از captureStream خود ویدیو
    let gotAudio = false;
    if (audioCtx) {
      try {
        const src = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        src.connect(dest);
        await audioCtx.resume?.();
        tracks.push(...dest.stream.getAudioTracks());
        gotAudio = true;
      } catch {
        gotAudio = false;
      }
    }
    if (!gotAudio) {
      const cap = video.captureStream?.bind(video) || video.mozCaptureStream?.bind(video);
      if (cap) {
        try {
          tracks.push(...cap().getAudioTracks());
        } catch {
          /* بدون صدا */
        }
      }
      video.muted = !tracks.some((t) => t.kind === "audio");
    }
    stream = new MediaStream(tracks);

    video.currentTime = start;
    await waitEvent(video, "seeked", signal);
    ctx.drawImage(video, 0, 0, outW, outH);

    const chunks = [];
    const opts = { mimeType: mime };
    opts.videoBitsPerSecond = vbps || Math.min(8_000_000, Math.round(outW * outH * 30 * 0.12));
    opts.audioBitsPerSecond = AUDIO_BPS;
    try {
      recorder = new MediaRecorder(stream, opts);
    } catch {
      recorder = new MediaRecorder(stream);
    }
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };

    const finished = new Promise((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = (e) => reject(e?.error || new Error("recorder error"));
    });

    const len = Math.max(0.1, end - start);
    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      video.pause();
      if (recorder.state !== "inactive") recorder.stop();
    };
    const abortHandler = () => stop();
    signal?.addEventListener("abort", abortHandler, { once: true });

    const draw = () => {
      if (stopped) return;
      ctx.drawImage(video, 0, 0, outW, outH);
      const t = video.currentTime;
      onProgress?.(Math.min(1, Math.max(0, (t - start) / len)));
      if (t >= end || video.ended) {
        stop();
        return;
      }
      rafId = requestAnimationFrame(draw);
    };
    video.addEventListener("ended", stop, { once: true });

    recorder.start(1000);
    await video.play();
    rafId = requestAnimationFrame(draw);
    await finished;
    signal?.removeEventListener("abort", abortHandler);
    if (signal?.aborted) throw new VideoEncodeAbortedError();

    const type = (recorder.mimeType || mime).split(";")[0];
    const ext = type.includes("mp4") ? "mp4" : "webm";
    const base = (file.name || "video").replace(/\.[^.]+$/, "");
    onProgress?.(1);
    return new File(chunks, `${base}.${ext}`, { type, lastModified: Date.now() });
  } catch (err) {
    if (signal?.aborted) throw new VideoEncodeAbortedError();
    throw err;
  } finally {
    cleanup();
  }
}
