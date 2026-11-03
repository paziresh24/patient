import { useEffect, useRef, useState } from "react";
import classNames from "@/common/utils/classNames";
import PlayIcon from "../icons/PlayIcon";
import PauseIcon from "../icons/PauseIcon";
import { useAudioPlayer } from "../context/AudioPlayerContext";

const SIZE = 220;
const R = 104; // شعاع حلقه‌ی پیشرفت
const CIRC = 2 * Math.PI * R;
const RING_ZONE = 40; // فاصله از لبه که کشیدن انگشت، جلو و عقب بردن حساب می‌شود

function fmt(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * پیام ویدیویی گرد در چت، به سبک تلگرام:
 * - خودش پخش نمی‌شود (پخشِ هم‌زمانِ همه‌ی ویدیوها آیفون را کند می‌کرد).
 * - لمس کوتاه پخش یا توقف، با علامتِ توقف وسطِ دایره.
 * - حلقه‌ی دورِ دایره پیشرفت را نشان می‌دهد و کشیدنِ انگشت روی آن جلو و عقب می‌برد.
 * - زمان پایینِ دایره: قبل از پخش مدت، هنگام پخش زمانِ گذشته از کل.
 * - نگه داشتن، منوی پیام (پاسخ، حذف و ...) را باز می‌کند (همان نگه‌داشتنِ MessageList).
 */
export default function VideoNoteBubble({ url, handoffTrack = null }) {
  const { openFloatingVideo, floatingVideo, floatingVideoTimeRef, closeFloatingVideo } = useAudioPlayer() || {};
  const videoRef = useRef(null);
  const rootRef = useRef(null);
  const pressStartRef = useRef(0);
  const seekingRef = useRef(false);
  const seekMovedRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seeking, setSeeking] = useState(false);

  // ویدیوی ضبط‌شده در مرورگر (webm) گاهی مدتش را «بی‌نهایت» می‌گوید.
  // پریدن به یک زمانِ خیلی دور مرورگر را مجبور می‌کند مدتِ واقعی را حساب کند.
  const onLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    if (Number.isFinite(v.duration) && v.duration > 0) {
      setDuration(v.duration);
      return;
    }
    const fix = () => {
      if (!Number.isFinite(v.duration)) return;
      v.removeEventListener("durationchange", fix);
      setDuration(v.duration);
      v.currentTime = 0.001;
    };
    v.addEventListener("durationchange", fix);
    v.currentTime = 1e101;
  };

  useEffect(() => {
    if (!playing) return undefined;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v && !seekingRef.current) setCurrent(v.currentTime);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // The video is either in its bubble or in the small circle, never both:
  // - it plays and the bubble leaves the screen (scroll, a jump to the pinned message, leaving the page)
  //   -> it carries on in the circle, like Telegram's;
  // - the bubble is back on the screen -> the circle goes away and the bubble takes the video over, at the same second.
  const live = useRef({});
  live.current = { playing, track: handoffTrack, open: openFloatingVideo, time: current, floatingVideo, takeBack: null };
  const visibleRef = useRef(false);

  const takeBack = () => {
    const t = floatingVideoTimeRef?.current || 0;
    closeFloatingVideo?.();
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    try {
      v.currentTime = t;
    } catch {
      /* metadata not ready: starts from the top */
    }
    setStarted(true);
    setCurrent(t);
    v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };
  live.current.takeBack = takeBack;

  const handOff = (time) => {
    const { track, open } = live.current;
    if (typeof open !== "function") return;
    open({ ...(track || {}), playerId: track?.playerId || `video-${url}`, url, startAt: Number.isFinite(time) ? time : 0 });
  };

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      visibleRef.current = true;
      return undefined;
    }
    const io = new IntersectionObserver(([entry]) => {
      visibleRef.current = entry.isIntersecting;
      const cur = live.current;
      if (!entry.isIntersecting) {
        const v = videoRef.current;
        if (cur.playing && v) {
          const t = v.currentTime;
          v.pause();
          setPlaying(false);
          handOff(t);
        }
      } else if (cur.floatingVideo?.url === url) {
        cur.takeBack?.();
      }
    });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  // the circle for this video opened while the bubble is on the screen: take it back at once
  useEffect(() => {
    if (floatingVideo?.url === url && visibleRef.current) takeBack();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floatingVideo]);

  // the bubble itself goes away while playing (the chat closes): the circle carries it on
  useEffect(
    () => () => {
      const { playing: wasPlaying, time } = live.current;
      if (wasPlaying) handOff(time);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      v.pause();
      setPlaying(false);
    } else {
      v.muted = false;
      setStarted(true);
      v.play().catch(() => setPlaying(false));
      setPlaying(true);
    }
  };

  // زاویه‌ی انگشت روی حلقه به زمان؛ اگر انگشت وسطِ دایره باشد null
  const timeFromPointer = (e) => {
    const el = rootRef.current;
    if (!el || !duration) return null;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    const scale = rect.width / SIZE;
    if (Math.hypot(x, y) < (SIZE / 2 - RING_ZONE) * scale) return null;
    let a = Math.atan2(y, x) + Math.PI / 2;
    if (a < 0) a += 2 * Math.PI;
    return (a / (2 * Math.PI)) * duration;
  };

  const onPointerDown = (e) => {
    pressStartRef.current = Date.now();
    seekMovedRef.current = false;
    if (!started || e.currentTarget.closest(".message-item--selecting")) return;
    if (timeFromPointer(e) === null) return;
    seekingRef.current = true;
    setSeeking(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* بعضی مرورگرها پشتیبانی نمی‌کنند */
    }
  };

  const onPointerMove = (e) => {
    if (!seekingRef.current) return;
    const t = timeFromPointer(e);
    if (t === null) return;
    seekMovedRef.current = true;
    e.preventDefault();
    e.stopPropagation();
    setCurrent(t);
    const v = videoRef.current;
    if (v) v.currentTime = t;
  };

  const endSeek = () => {
    seekingRef.current = false;
    setSeeking(false);
  };

  const onClick = (e) => {
    // در حالت انتخاب، لمس پیام را انتخاب می‌کند نه پخش
    if (e.currentTarget.closest(".message-item--selecting")) return;
    e.stopPropagation();
    // کشیدن روی حلقه، لمس حساب نمی‌شود
    if (seekMovedRef.current) {
      seekMovedRef.current = false;
      return;
    }
    // رها کردن بعد از نگه داشتن، لمس حساب نمی‌شود
    if (Date.now() - pressStartRef.current > 450) return;
    togglePlay();
  };

  const onEnded = () => {
    const v = videoRef.current;
    if (v) v.currentTime = 0;
    setPlaying(false);
    setStarted(false);
    setCurrent(0);
  };

  const progress = duration ? Math.min(current / duration, 1) : 0;
  const angle = progress * 2 * Math.PI - Math.PI / 2;
  const knobX = SIZE / 2 + R * Math.cos(angle);
  const knobY = SIZE / 2 + R * Math.sin(angle);
  const paused = started && !playing;

  return (
    <div
      ref={rootRef}
      className={classNames(
        // video-note-bubble: MessageList.jsx looks it up with closest()
        "video-note-bubble relative block h-[220px] w-[220px] select-none overflow-hidden rounded-full bg-slate-900 [-webkit-touch-callout:none]",
        started && "touch-none"
      )}
      role="button"
      tabIndex={0}
      aria-label={playing ? "توقف پیام ویدیویی" : "پخش پیام ویدیویی"}
      title="لمس: پخش یا توقف · کشیدن روی حلقه: جلو و عقب · نگه داشتن: گزینه‌ها"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endSeek}
      onPointerCancel={endSeek}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          togglePlay();
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* #t=0.001 تا آیفون فریم اول را به‌جای کادر سیاه نشان دهد */}
      <video
        ref={videoRef}
        src={`${url}#t=0.001`}
        className="pointer-events-none block h-full w-full object-cover"
        playsInline
        preload="metadata"
        onLoadedMetadata={onLoadedMetadata}
        onEnded={onEnded}
      />

      {started && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} className="fill-none stroke-white/[0.28] [stroke-width:5]" />
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            className="fill-none stroke-white [stroke-linecap:round] [stroke-width:5]"
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - progress)}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
          <circle cx={knobX} cy={knobY} r={seeking ? 9 : 6} className="fill-white" />
        </svg>
      )}

      {!playing && !seeking && (
        <span className="pointer-events-none absolute inset-0 m-auto flex h-12 w-12 items-center justify-center rounded-full bg-black/45 text-white" aria-hidden>
          {paused ? <PauseIcon className="h-[22px] w-[22px]" /> : <PlayIcon className="h-[22px] w-[22px]" />}
        </span>
      )}

      <span className="pointer-events-none absolute bottom-3.5 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-xs tabular-nums text-white [direction:ltr]" aria-hidden>
        {started ? `${fmt(current)} / ${fmt(duration)}` : fmt(duration)}
      </span>
    </div>
  );
}
