import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { goToMessage } from "../utils/goToMessage";
import { useAudioPlayer } from "../context/AudioPlayerContext";
import PlayIcon from "../icons/PlayIcon";
import CloseIcon from "@/common/components/icons/close";

const SIZE = 132;
const R = 62;
const CIRC = 2 * Math.PI * R;
const EDGE = 8;

/** A round video message that carries on in a small circle over the site, like Telegram's. Drag it, tap to pause. */
export default function GlobalVideoNoteFloat() {
  const { floatingVideo, floatingVideoTimeRef, closeFloatingVideo } = useAudioPlayer() || {};
  const router = useRouter();
  const videoRef = useRef(null);
  const dragRef = useRef(null);
  const [pos, setPos] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const url = floatingVideo?.url;

  useEffect(() => {
    if (!url) return;
    setPos({ x: Math.max(EDGE, window.innerWidth - SIZE - 12), y: 72 });
    setProgress(0);
  }, [url]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !url) return;
    v.muted = false;
    const start = floatingVideo?.startAt || 0;
    const go = () => {
      try {
        if (start > 0) v.currentTime = start;
      } catch {
        /* starts from the top */
      }
      v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    };
    if (v.readyState >= 1) go();
    else v.addEventListener("loadedmetadata", go, { once: true });
    return () => v.removeEventListener("loadedmetadata", go);
    // the video element exists only once the circle has its place (pos)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, pos != null]);

  if (!url || !pos) return null;

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    if (floatingVideoTimeRef) floatingVideoTimeRef.current = v.currentTime;
    setProgress(v.duration > 0 ? Math.min(1, v.currentTime / v.duration) : 0);
  };
  // A tap takes the user back to the message; its bubble then takes the video over at the same second.
  const openMessage = () => {
    if (floatingVideo?.ticketId) goToMessage(router, floatingVideo);
    else {
      const v = videoRef.current;
      if (!v) return;
      if (v.paused) v.play().then(() => setPlaying(true)).catch(() => {});
      else {
        v.pause();
        setPlaying(false);
      }
    }
  };
  const onPointerDown = (e) => {
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    setPos({
      x: Math.min(window.innerWidth - SIZE - EDGE, Math.max(EDGE, d.ox + dx)),
      y: Math.min(window.innerHeight - SIZE - EDGE, Math.max(EDGE, d.oy + dy)),
    });
  };
  const onPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d && !d.moved) openMessage();
  };

  return (
    <div
      className="fixed z-[10600] touch-none select-none"
      style={{ left: pos.x, top: pos.y, width: SIZE, height: SIZE }}
      role="region"
      aria-label="پیام ویدیویی در حال پخش"
    >
      <div
        className="relative h-full w-full cursor-pointer overflow-hidden rounded-full bg-slate-900 shadow-[0_3px_14px_rgba(0,0,0,0.35)]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (dragRef.current = null)}
      >
        <video
          ref={videoRef}
          src={url}
          className="pointer-events-none block h-full w-full object-cover"
          playsInline
          onTimeUpdate={onTimeUpdate}
          onEnded={closeFloatingVideo}
        />
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} className="fill-none stroke-white/[0.28] [stroke-width:3]" />
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            className="fill-none stroke-white [stroke-linecap:round] [stroke-width:3]"
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - progress)}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </svg>
        {!playing ? (
          <span className="pointer-events-none absolute inset-0 m-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white" aria-hidden>
            <PlayIcon className="h-5 w-5" />
          </span>
        ) : null}
      </div>
      <button
        type="button"
        className="absolute -end-1 -top-1 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border-0 bg-black/60 p-0 text-white"
        onClick={closeFloatingVideo}
        aria-label="بستن پیام ویدیویی"
      >
        <CloseIcon className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
