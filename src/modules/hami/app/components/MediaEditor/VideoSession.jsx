import { useEffect, useRef, useState } from "react";
import {
  QUALITIES,
  canReencodeVideo,
  estimateVideoSize,
  formatMb,
  formatClock,
  reencodeVideo,
} from "./videoOps";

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
    <div className="me-session">
      <div className="me-topbar">
        <button type="button" className="me-textbtn" onClick={onCancel} disabled={!!encoding}>
          انصراف
        </button>
        <span className="me-title">ویدیو</span>
        <button type="button" className="me-textbtn me-textbtn--primary" onClick={apply} disabled={!!encoding || !duration}>
          تأیید
        </button>
      </div>

      <div className="me-stage me-stage--session" onClick={togglePlay}>
        {url && (
          <video
            ref={videoRef}
            className="me-main"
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
          <span className="me-play" aria-hidden>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        )}
        {encoding && (
          <div className="me-encoding" onClick={(e) => e.stopPropagation()}>
            <div className="me-encoding__bar">
              <span style={{ width: `${Math.round(encoding.progress * 100)}%` }} />
            </div>
            <span>
              در حال آماده‌سازی ویدیو {Math.round(encoding.progress * 100).toLocaleString("fa-IR")}٪
            </span>
            <button type="button" className="me-pill" onClick={cancelEncode}>
              لغو
            </button>
          </div>
        )}
      </div>

      <div className="me-session-controls">
        {supported ? (
          <>
            <div
              className="me-trim"
              dir="ltr"
              ref={trackRef}
              onPointerMove={onHandleMove}
              onPointerUp={onHandleUp}
              onPointerCancel={onHandleUp}
            >
              <div className="me-trim__frames">
                {frames.map((f, i) => (
                  <img key={i} src={f} alt="" draggable={false} />
                ))}
              </div>
              <div className="me-trim__shade" style={{ left: 0, width: pct(range.start) }} />
              <div className="me-trim__shade" style={{ left: pct(range.end), right: 0 }} />
              <div className="me-trim__sel" style={{ left: pct(range.start), width: pct(range.end - range.start) }} />
              <div className="me-trim__head" style={{ left: pct(time) }} />
              <button
                type="button"
                className="me-trim__handle me-trim__handle--start"
                style={{ left: pct(range.start) }}
                onPointerDown={onHandleDown("start")}
                aria-label="شروع"
              />
              <button
                type="button"
                className="me-trim__handle me-trim__handle--end"
                style={{ left: pct(range.end) }}
                onPointerDown={onHandleDown("end")}
                aria-label="پایان"
              />
            </div>
            <div className="me-trim__info">
              <span>
                {formatClock(range.start)} تا {formatClock(range.end)}
              </span>
              <span>حدود {formatMb(estimate)}</span>
            </div>
            <div className="me-row">
              {QUALITIES.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className={`me-pill ${quality === q.id ? "is-active" : ""}`}
                  disabled={!!encoding || (q.height && srcHeight && srcHeight <= q.height)}
                  onClick={() => setQuality(q.id)}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="me-note">این مرورگر برش و تغییر کیفیت ویدیو را پشتیبانی نمی‌کند. ویدیو همان‌طور که هست فرستاده می‌شود.</p>
        )}
        {error && <p className="me-note me-note--error">{error}</p>}
      </div>
    </div>
  );
}
