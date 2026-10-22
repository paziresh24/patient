import { useEffect, useRef, useState } from "react";
import {
  QUALITIES,
  canReencodeVideo,
  estimateVideoSize,
  formatMb,
  formatClock,
  reencodeVideo,
} from "./videoOps";
import classNames from "@/common/utils/classNames";
import PlayIcon from "../../icons/PlayIcon";

const TAP = "[-webkit-tap-highlight-color:transparent]";
const TEXT_BTN = `h-10 cursor-pointer rounded-full border-0 bg-transparent px-3 text-[15px] font-medium text-slate-700 active:bg-black/[0.06] disabled:opacity-40 ${TAP}`;
const PILL = `inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border-0 bg-slate-100 px-3.5 py-1.5 text-[13px] font-semibold text-slate-700 disabled:opacity-40 ${TAP}`;
const SHADE = "pointer-events-none absolute bottom-0 top-0 bg-black/60";
const HANDLE =
  "absolute -bottom-0.5 -top-0.5 w-3.5 cursor-ew-resize touch-none border-0 bg-yellow-400 p-0 before:absolute before:-inset-x-2.5 before:-inset-y-2 before:content-[''] after:absolute after:left-1/2 after:top-1/2 after:-ml-px after:-mt-[7px] after:h-3.5 after:w-0.5 after:rounded-[1px] after:bg-black/55 after:content-['']";

const MIN_LEN = 0.5;
const FRAME_COUNT = 8;

// چند فریم کوچک برای پس‌زمینه‌ی نوار زمان
function useFrames(url, duration) {
  const [frames, setFrames] = useState([]);
  useEffect(() => {
    if (!url || !duration) return undefined;
    let dead = false;
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = url;
    const out = [];
    const grab = async () => {
      for (let i = 0; i < FRAME_COUNT && !dead; i++) {
        const t = Math.min(duration - 0.05, (duration * (i + 0.5)) / FRAME_COUNT);
        await new Promise((res) => {
          const done = () => {
            v.removeEventListener("seeked", done);
            res();
          };
          v.addEventListener("seeked", done);
          v.currentTime = Math.max(0, t);
          setTimeout(done, 1500);
        });
        if (dead || !v.videoWidth) break;
        const c = document.createElement("canvas");
        c.height = 48;
        c.width = Math.max(1, Math.round((v.videoWidth * 48) / v.videoHeight));
        c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        out.push(c.toDataURL("image/jpeg", 0.6));
        setFrames([...out]);
      }
    };
    v.addEventListener("loadeddata", grab, { once: true });
    return () => {
      dead = true;
      v.removeAttribute("src");
      v.load();
    };
  }, [url, duration]);
  return frames;
}

/** برش و کیفیت ویدیو پیش از ارسال، شبیه تلگرام */
export default function VideoSession({ file, onDone, onCancel }) {
  const supported = canReencodeVideo();
  const [url, setUrl] = useState(null);
  const [duration, setDuration] = useState(0);
  const [srcHeight, setSrcHeight] = useState(0);
  const [range, setRange] = useState({ start: 0, end: 0 });
  const [quality, setQuality] = useState("orig");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [encoding, setEncoding] = useState(null); // { progress }
  const [error, setError] = useState("");
  const videoRef = useRef(null);
  const trackRef = useRef(null);
  const abortRef = useRef(null);
  const frames = useFrames(url, duration);

  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const onMeta = () => {
    const v = videoRef.current;
    if (!v) return;
    setSrcHeight(v.videoHeight || 0);
    if (Number.isFinite(v.duration)) {
      setDuration(v.duration);
      setRange({ start: 0, end: v.duration });
      return;
    }
    // webm ضبط‌شده طول ندارد؛ با پرش به انتها طولش را می‌فهمیم
    const fix = () => {
      if (!Number.isFinite(v.duration)) return;
      v.removeEventListener("durationchange", fix);
      v.currentTime = 0;
      setDuration(v.duration);
      setRange({ start: 0, end: v.duration });
    };
    v.addEventListener("durationchange", fix);
    v.currentTime = 1e9;
  };

  // پخش فقط داخل بازه‌ی انتخاب‌شده
  const onTime = () => {
    const v = videoRef.current;
    if (!v) return;
    setTime(v.currentTime);
    if (v.currentTime >= range.end - 0.02) {
      v.pause();
      v.currentTime = range.start;
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v || encoding) return;
    if (v.paused) {
      if (v.currentTime < range.start || v.currentTime >= range.end - 0.05) v.currentTime = range.start;
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const dragRef = useRef(null);
  const timeAt = (clientX) => {
    const r = trackRef.current.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * duration;
  };
  const onHandleDown = (which) => (e) => {
    if (!duration || encoding) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = which;
    videoRef.current?.pause();
  };
  const onHandleMove = (e) => {
    const which = dragRef.current;
    if (!which) return;
    const t = timeAt(e.clientX);
    setRange((r) => {
      const next =
        which === "start"
          ? { ...r, start: Math.min(t, r.end - Math.min(MIN_LEN, duration)) }
          : { ...r, end: Math.max(t, r.start + Math.min(MIN_LEN, duration)) };
      next.start = Math.max(0, next.start);
      next.end = Math.min(duration, next.end);
      if (videoRef.current) videoRef.current.currentTime = which === "start" ? next.start : next.end;
      return next;
    });
  };
  const onHandleUp = () => {
    if (dragRef.current && videoRef.current) videoRef.current.currentTime = range.start;
    dragRef.current = null;
  };

  const trimmed = duration > 0 && (range.start > 0.05 || range.end < duration - 0.05);
  const changed = supported && (trimmed || quality !== "orig");
  const estimate = estimateVideoSize({
    fileSize: file.size,
    duration,
    start: range.start,
    end: range.end,
    quality,
    srcHeight,
  });

  const apply = async () => {
    if (!changed) {
      onCancel();
      return;
    }
    videoRef.current?.pause();
    const q = QUALITIES.find((x) => x.id === quality);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setError("");
    setEncoding({ progress: 0 });
    try {
      const out = await reencodeVideo(file, {
        start: range.start,
        end: range.end,
        height: q?.height || null,
        vbps: q?.vbps || null,
        signal: ctrl.signal,
        onProgress: (p) => setEncoding({ progress: p }),
      });
      if (ctrl.signal.aborted) return;
      onDone(out);
    } catch (err) {
      if (!ctrl.signal.aborted) {
        console.error("video re-encode failed", err);
        setError("ساختن ویدیو ممکن نشد. ویدیوی اصلی فرستاده می‌شود.");
      }
      setEncoding(null);
    } finally {
      abortRef.current = null;
    }
  };

  const cancelEncode = () => {
    abortRef.current?.abort();
    setEncoding(null);
  };

  const pct = (t) => (duration ? `${(t / duration) * 100}%` : "0%");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-2">
        <button type="button" className={TEXT_BTN} onClick={onCancel} disabled={!!encoding}>
          انصراف
        </button>
        <span className="text-base font-medium">ویدیو</span>
        <button type="button" className={classNames(TEXT_BTN, "font-bold text-primary")} onClick={apply} disabled={!!encoding || !duration}>
          تأیید
        </button>
      </div>

      <div
        className="relative flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden bg-slate-100 p-3"
        onClick={togglePlay}
      >
        {url && (
          <video
            ref={videoRef}
            className="me-main pointer-events-auto max-h-full max-w-full object-contain"
            src={url}
            playsInline
            preload="auto"
            onLoadedMetadata={onMeta}
            onTimeUpdate={onTime}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
          />
        )}
        {!playing && !encoding && (
          <span
            className="pointer-events-none absolute flex h-[60px] w-[60px] items-center justify-center rounded-full bg-black/50 text-white"
            aria-hidden
          >
            <PlayIcon className="h-7 w-7" />
          </span>
        )}
        {encoding && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3.5 bg-white/90 text-sm text-slate-900" onClick={(e) => e.stopPropagation()}>
            <div className="h-1 w-[min(260px,70%)] overflow-hidden rounded-sm bg-slate-200">
              <span className="block h-full bg-primary transition-[width] duration-200 ease-linear" style={{ width: `${Math.round(encoding.progress * 100)}%` }} />
            </div>
            <span>
              در حال آماده‌سازی ویدیو {Math.round(encoding.progress * 100).toLocaleString("fa-IR")}٪
            </span>
            <button type="button" className={PILL} onClick={cancelEncode}>
              لغو
            </button>
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-2.5 border-t border-slate-100 bg-white px-3 pb-3.5 pt-2.5 [@media(min-width:900px)]:mx-auto [@media(min-width:900px)]:w-full [@media(min-width:900px)]:max-w-[640px]">
        {supported ? (
          <>
            <div
              className="relative mx-[18px] h-12 touch-none rounded-lg bg-slate-200"
              dir="ltr"
              ref={trackRef}
              onPointerMove={onHandleMove}
              onPointerUp={onHandleUp}
              onPointerCancel={onHandleUp}
            >
              <div className="absolute inset-0 flex overflow-hidden rounded-lg">
                {frames.map((f, i) => (
                  <img className="h-full min-w-0 flex-1 object-cover pointer-events-none" key={i} src={f} alt="" draggable={false} />
                ))}
              </div>
              <div className={SHADE} style={{ left: 0, width: pct(range.start) }} />
              <div className={SHADE} style={{ left: pct(range.end), right: 0 }} />
              <div className="pointer-events-none absolute -bottom-0.5 -top-0.5 border-y-2 border-yellow-400" style={{ left: pct(range.start), width: pct(range.end - range.start) }} />
              <div className="pointer-events-none absolute -bottom-1 -top-1 -ml-px w-0.5 rounded-[1px] bg-white" style={{ left: pct(time) }} />
              <button
                type="button"
                className={classNames(HANDLE, "-ml-3.5 rounded-l-lg")}
                style={{ left: pct(range.start) }}
                onPointerDown={onHandleDown("start")}
                aria-label="شروع"
              />
              <button
                type="button"
                className={classNames(HANDLE, "rounded-r-lg")}
                style={{ left: pct(range.end) }}
                onPointerDown={onHandleDown("end")}
                aria-label="پایان"
              />
            </div>
            <div className="flex justify-between px-3.5 text-[13px] text-slate-500">
              <span>
                {formatClock(range.start)} تا {formatClock(range.end)}
              </span>
              <span>حدود {formatMb(estimate)}</span>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {QUALITIES.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className={classNames(PILL, quality === q.id && "bg-primary text-white")}
                  disabled={!!encoding || (q.height && srcHeight && srcHeight <= q.height)}
                  onClick={() => setQuality(q.id)}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="m-0 text-center text-[13px] leading-[1.7] text-slate-500">این مرورگر برش و تغییر کیفیت ویدیو را پشتیبانی نمی‌کند. ویدیو همان‌طور که هست فرستاده می‌شود.</p>
        )}
        {error && <p className="m-0 text-center text-[13px] leading-[1.7] text-red-600">{error}</p>}
      </div>
    </div>
  );
}
