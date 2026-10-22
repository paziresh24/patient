import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { showErrorToast } from "../utils/notifications";
import { VIDEO_NOTE_MAX_MS, markCameraBlocked, pickVideoNoteMimeType } from "../utils/videoNote";
import classNames from "@/common/utils/classNames";
import RefreshIcon from "@/common/components/icons/refresh";
import ChevronIcon from "@/common/components/icons/chevron";
import LockIcon from "../icons/LockIcon";
import ArrowUpIcon from "../icons/ArrowUpIcon";
import VideoIcon from "../icons/VideoIcon";


const SIZE = 480;
const RING_RADIUS = 136;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/**
 * پیام ویدیویی گرد، با همان چیدمان تلگرام (فقط پشت beta).
 * ضبط از روی یک بوم مربعی انجام می‌شود تا عوض کردن دوربین وسط ضبط، ضبط را نشکند.
 * والد با stop(true) می‌فرستد و با stop(false) لغو می‌کند. onDone(blob | null) یک بار صدا زده می‌شود.
 */
const VideoNoteRecorder = forwardRef(function VideoNoteRecorder(
  { onDone, locked, onCancel, onSend },
  ref
) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const camStreamRef = useRef(null);
  const audioStreamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const sendRef = useRef(true);
  const doneRef = useRef(false);
  const stopRequestedRef = useRef(null);
  const startRef = useRef(0);
  const rafRef = useRef(0);
  const facingRef = useRef("user");
  const flippingRef = useRef(false);
  const [facing, setFacing] = useState("user");
  const [elapsed, setElapsed] = useState(0);
  const [ready, setReady] = useState(false);
  const [canFlip, setCanFlip] = useState(false);

  const stopTracks = () => {
    cancelAnimationFrame(rafRef.current);
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    audioStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    audioStreamRef.current = null;
  };

  const finish = (blob) => {
    if (doneRef.current) return;
    doneRef.current = true;
    stopTracks();
    onDone?.(blob);
  };

  const stop = (send) => {
    sendRef.current = send;
    const rec = recorderRef.current;
    if (rec && rec.state === "recording") {
      rec.stop();
    } else if (!rec) {
      stopRequestedRef.current = send;
      if (!send) finish(null);
    }
  };

  useImperativeHandle(ref, () => ({ stop }));

  const attachCamera = async (cam) => {
    camStreamRef.current = cam;
    if (videoRef.current) {
      videoRef.current.srcObject = cam;
      await videoRef.current.play().catch(() => {});
    }
  };

  const openCamera = async (mode) => {
    const cam = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: mode, width: { ideal: 640 }, height: { ideal: 640 } },
      audio: false,
    });
    await attachCamera(cam);
  };

  // بیشتر گوشی‌های اندروید دو دوربین را هم‌زمان باز نمی‌کنند: اول دوربین فعلی بسته می‌شود
  const flipCamera = async (e) => {
    e?.stopPropagation();
    if (flippingRef.current) return;
    flippingRef.current = true;
    const next = facingRef.current === "user" ? "environment" : "user";
    const prevDeviceId = camStreamRef.current?.getVideoTracks()[0]?.getSettings?.().deviceId;
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    const size = { width: { ideal: 640 }, height: { ideal: 640 } };
    const tries = [
      { video: { facingMode: { exact: next }, ...size } },
      async () => {
        const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
        const other = cams.find((d) => d.deviceId && d.deviceId !== prevDeviceId);
        return other ? { video: { deviceId: { exact: other.deviceId }, ...size } } : null;
      },
    ];
    try {
      for (const t of tries) {
        const constraints = typeof t === "function" ? await t() : t;
        if (!constraints) continue;
        try {
          const cam = await navigator.mediaDevices.getUserMedia({ ...constraints, audio: false });
          await attachCamera(cam);
          facingRef.current = next;
          setFacing(next);
          return;
        } catch (err) {
          console.warn("Camera flip attempt failed:", err);
        }
      }
      showErrorToast("دوربین دیگری در دسترس نیست.");
      await openCamera(facingRef.current).catch(() => {});
    } finally {
      flippingRef.current = false;
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await openCamera("user");
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled || doneRef.current) {
          mic.getTracks().forEach((t) => t.stop());
          stopTracks();
          return;
        }
        audioStreamRef.current = mic;
        navigator.mediaDevices
          .enumerateDevices()
          .then((d) => setCanFlip(d.filter((x) => x.kind === "videoinput").length > 1))
          .catch(() => {});

        // هر فریم دوربین، بریده‌شده و مربعی، روی بوم
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        const draw = () => {
          const v = videoRef.current;
          if (v && v.videoWidth) {
            const side = Math.min(v.videoWidth, v.videoHeight);
            const sx = (v.videoWidth - side) / 2;
            const sy = (v.videoHeight - side) / 2;
            ctx.save();
            if (facingRef.current === "user") {
              ctx.translate(SIZE, 0);
              ctx.scale(-1, 1);
            }
            ctx.drawImage(v, sx, sy, side, side, 0, 0, SIZE, SIZE);
            ctx.restore();
          }
          rafRef.current = requestAnimationFrame(draw);
        };
        draw();

        const stream = canvas.captureStream(30);
        mic.getAudioTracks().forEach((t) => stream.addTrack(t));
        const mimeType = pickVideoNoteMimeType();
        const rec = new MediaRecorder(stream, {
          ...(mimeType ? { mimeType } : {}),
          videoBitsPerSecond: 600_000,
          audioBitsPerSecond: 48_000,
        });
        rec.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
        };
        rec.onstop = () => {
          const type = rec.mimeType || mimeType || "video/webm";
          const tooShort = Date.now() - startRef.current < 700;
          finish(
            sendRef.current && !tooShort && chunksRef.current.length
              ? new Blob(chunksRef.current, { type })
              : null
          );
        };
        recorderRef.current = rec;
        rec.start(200);
        startRef.current = Date.now();
        setReady(true);
        if (stopRequestedRef.current !== null) stop(stopRequestedRef.current);
      } catch (err) {
        console.error("Video note error:", err);
        markCameraBlocked();
        showErrorToast(
          err?.name === "NotAllowedError"
            ? "دسترسی به دوربین مجاز نیست. دکمه به ضبط صدا برگشت."
            : "این دستگاه پیام ویدیویی را پشتیبانی نمی‌کند. دکمه به ضبط صدا برگشت."
        );
        finish(null);
      }
    })();
    return () => {
      cancelled = true;
      const rec = recorderRef.current;
      if (rec && rec.state === "recording") {
        sendRef.current = false;
        rec.stop();
      }
      stopTracks();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    const id = setInterval(() => {
      const ms = Date.now() - startRef.current;
      setElapsed(ms);
      if (ms >= VIDEO_NOTE_MAX_MS) stop(true);
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const seconds = Math.floor(elapsed / 1000);
  const tenths = Math.floor((elapsed % 1000) / 100);
  const label = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")},${tenths}`;
  const progress = Math.min(1, elapsed / VIDEO_NOTE_MAX_MS);

  return createPortal(
    <div
      className="pointer-events-none fixed inset-0 z-[10050] select-none [-webkit-user-select:none]"
      role="dialog"
      aria-label="ضبط پیام ویدیویی"
    >
      <div className="absolute inset-0 bg-white" />

      <div className="absolute inset-x-0 bottom-16 top-0 flex flex-col items-center justify-center gap-[18px]">
        <div className="relative aspect-square w-[min(78vw,300px)]">
          <video
            ref={videoRef}
            className={classNames(
              "h-full w-full rounded-full bg-slate-900 object-cover",
              facing === "user" && "-scale-x-100"
            )}
            muted
            playsInline
            autoPlay
          />
          <svg className="absolute -inset-[3%] h-[106%] w-[106%] -rotate-90" viewBox="0 0 280 280" aria-hidden>
            <circle
              className="fill-none stroke-primary transition-[stroke-dashoffset] duration-100 ease-linear [stroke-linecap:round] [stroke-width:4]"
              cx="140"
              cy="140"
              r={RING_RADIUS}
              strokeDasharray={RING_LENGTH}
              strokeDashoffset={RING_LENGTH * (1 - progress)}
            />
          </svg>
        </div>
        {canFlip && (
          <button
            type="button"
            className="pointer-events-auto flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border-0 bg-slate-100 text-slate-700 active:bg-slate-200"
            onClick={flipCamera}
            aria-label="عوض کردن دوربین"
          >
            <RefreshIcon className="h-6 w-6" aria-hidden />
          </button>
        )}
      </div>

      {!locked && (
        <div
          className={`absolute end-3.5 bottom-[calc(80px+env(safe-area-inset-bottom))] flex w-10 animate-[vnr-lock-bob_1.4s_ease-in-out_infinite] flex-col items-center gap-1.5 rounded-full border border-slate-200 bg-white py-2.5 text-slate-500`}
          aria-hidden
        >
          <LockIcon className="h-5 w-5" />
          <ChevronIcon dir="top" className="h-3 w-3" />
        </div>
      )}

      <div
        className={classNames(
          `absolute inset-x-0 bottom-0 flex h-[calc(60px+env(safe-area-inset-bottom))] items-center gap-3 border-t border-slate-100 bg-white px-2.5 pb-[env(safe-area-inset-bottom)] text-slate-900`,
          locked && "pointer-events-auto"
        )}
        dir="rtl"
      >
        {locked ? (
          <button
            type="button"
            className="flex h-[52px] w-[52px] flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-primary text-white"
            onClick={onSend} aria-label="ارسال پیام ویدیویی">
            <ArrowUpIcon className="h-6 w-6" strokeWidth="2" aria-hidden />
          </button>
        ) : (
          <span
            className="flex h-[52px] w-[52px] flex-none items-center justify-center rounded-full border-0 bg-primary text-white"
            aria-hidden
          >
            <VideoIcon className="h-6 w-6" />
          </span>
        )}
        <div className="flex flex-1 justify-center">
          {locked ? (
            <button type="button" className="cursor-pointer border-0 bg-transparent px-4 py-2 text-base font-medium text-primary" onClick={onCancel}>
              لغو
            </button>
          ) : (
            <span className="flex animate-[vnr-slide_1.4s_ease-in-out_infinite] items-center gap-1 text-[15px] text-slate-500">
              <ChevronIcon dir="left" className="h-3 w-3" aria-hidden />
              برای لغو بکشید
            </span>
          )}
        </div>
        <div className="flex flex-none items-center gap-2 text-[15px] tabular-nums [direction:ltr]">
          <span className="h-2.5 w-2.5 animate-[vnr-blink_1s_ease-in-out_infinite] rounded-full bg-red-600" aria-hidden />
          <span>{label}</span>
        </div>
      </div>

      <canvas ref={canvasRef} width={SIZE} height={SIZE} className="absolute h-px w-px opacity-0" aria-hidden />
    </div>,
    document.body
  );
});

export default VideoNoteRecorder;
