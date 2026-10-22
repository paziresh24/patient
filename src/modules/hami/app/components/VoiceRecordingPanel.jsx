import { useEffect, useRef } from "react";
import cn from "@/common/utils/classNames";

const BETA_BTN =
  "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-slate-500 disabled:cursor-not-allowed disabled:opacity-50";

const BAR_WIDTH = 3;
const BAR_GAP = 2;
const BAR_STEP = BAR_WIDTH + BAR_GAP;
const MIN_BARS = 28;
const MAX_BARS = 52;
const MAX_WAVE_WIDTH = 360;

function formatDuration(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function resolveBarCount(width) {
  if (!width || width <= 0) return MIN_BARS;
  const fitted = Math.floor(width / BAR_STEP);
  return clamp(fitted, MIN_BARS, MAX_BARS);
}

function drawWaveform(canvas, levels, nearLimit) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;

  const renderWidth = Math.round(width * dpr);
  const renderHeight = Math.round(height * dpr);
  if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
    canvas.width = renderWidth;
    canvas.height = renderHeight;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const barCount = levels.length;
  const totalBarsWidth = barCount * BAR_WIDTH + Math.max(0, barCount - 1) * BAR_GAP;
  const startX = (width - totalBarsWidth) / 2;
  const centerY = height / 2;
  const maxHalfHeight = height * 0.42;

  const topColor = nearLimit ? "rgba(239, 68, 68, 0.95)" : "rgba(56, 97, 251, 0.95)";
  const bottomColor = nearLimit ? "rgba(248, 113, 113, 0.55)" : "rgba(96, 165, 250, 0.55)";

  for (let i = 0; i < barCount; i += 1) {
    const level = clamp(levels[i] || 0.08, 0.08, 1);
    const halfHeight = Math.max(2, level * maxHalfHeight);
    const x = startX + i * BAR_STEP;
    const y = centerY - halfHeight;
    const barHeight = halfHeight * 2;
    const radius = Math.min(BAR_WIDTH / 2, barHeight / 2);

    const gradient = ctx.createLinearGradient(x, y, x, y + barHeight);
    gradient.addColorStop(0, topColor);
    gradient.addColorStop(1, bottomColor);

    ctx.fillStyle = gradient;
    ctx.globalAlpha = 0.45 + level * 0.55;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, BAR_WIDTH, barHeight, radius);
    } else {
      ctx.rect(x, y, BAR_WIDTH, barHeight);
    }
    ctx.fill();
  }

  ctx.globalAlpha = 1;
}

export default function VoiceRecordingPanel({
  stream,
  elapsedMs = 0,
  maxMs = 3 * 60 * 1000,
  onCancel,
  onStop,
  disabled = false,
}) {
  const canvasRef = useRef(null);
  const waveWrapRef = useRef(null);
  const levelsRef = useRef(new Array(MIN_BARS).fill(0.08));
  const barCountRef = useRef(MIN_BARS);
  const rafRef = useRef(null);
  const nearLimitRef = useRef(false);

  useEffect(() => {
    nearLimitRef.current = maxMs > 0 && elapsedMs / maxMs >= 0.85;
    const canvas = canvasRef.current;
    if (canvas) {
      drawWaveform(canvas, levelsRef.current, nearLimitRef.current);
    }
  }, [elapsedMs, maxMs]);

  useEffect(() => {
    const waveWrap = waveWrapRef.current;
    if (!waveWrap) return undefined;

    const syncBarCount = () => {
      const width = Math.min(waveWrap.clientWidth || 0, MAX_WAVE_WIDTH);
      const nextCount = resolveBarCount(width);
      if (nextCount === barCountRef.current) return;
      barCountRef.current = nextCount;
      const prev = levelsRef.current;
      const next = new Array(nextCount).fill(0.08);
      for (let i = 0; i < nextCount; i += 1) {
        const sourceIndex = Math.floor((i / nextCount) * prev.length);
        next[i] = prev[sourceIndex] ?? 0.08;
      }
      levelsRef.current = next;
    };

    syncBarCount();
    const observer = new ResizeObserver(syncBarCount);
    observer.observe(waveWrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!stream) return undefined;

    let cancelled = false;
    const audioContext = new AudioContext();

    const resumeContext = () => {
      if (audioContext.state === "suspended") {
        audioContext.resume().catch(() => {});
      }
    };
    resumeContext();

    // برای نمایش موج از کپی جداگانه‌ی stream استفاده می‌شود تا AudioContext زنده روی همان ترکی
    // که MediaRecorder ضبط می‌کند سوار نشود (در iOS گاهی باعث ضبط بی‌صدا می‌شود)
    const analysisStream = typeof stream.clone === "function" ? stream.clone() : stream;
    const source = audioContext.createMediaStreamSource(analysisStream);
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.82;
    source.connect(analyser);

    const timeData = new Uint8Array(analyser.fftSize);

    const tick = () => {
      if (cancelled) return;
      resumeContext();
      analyser.getByteTimeDomainData(timeData);

      const barCount = barCountRef.current;
      const segmentSize = Math.max(1, Math.floor(timeData.length / barCount));

      for (let i = 0; i < barCount; i += 1) {
        const start = i * segmentSize;
        let sumSquares = 0;
        for (let j = 0; j < segmentSize; j += 1) {
          const sample = (timeData[start + j] - 128) / 128;
          sumSquares += sample * sample;
        }
        const rms = Math.sqrt(sumSquares / segmentSize);
        const target = clamp(rms * 2.8 + 0.06, 0.08, 1);
        const prev = levelsRef.current[i] || 0.08;
        levelsRef.current[i] = prev * 0.62 + target * 0.38;
      }

      const canvas = canvasRef.current;
      if (canvas) {
        drawWaveform(canvas, levelsRef.current, nearLimitRef.current);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      source.disconnect();
      analyser.disconnect();
      audioContext.close().catch(() => {});
      if (analysisStream !== stream) {
        analysisStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [stream]);

  const progress = maxMs > 0 ? Math.min(1, elapsedMs / maxMs) : 0;
  const nearLimit = progress >= 0.85;

  // کادر تازه (beta): یک ردیف شبیه تلگرام — حذف، زمان، موج زنده، توقف برای شنیدن
  const remainingSec = Math.max(0, Math.ceil((maxMs - elapsedMs) / 1000));
  const showRemaining = maxMs > 0 && maxMs - elapsedMs <= 30000;
  return (
    <div className="flex min-h-10 w-full min-w-0 items-center gap-2">
      <button
        type="button"
        className={BETA_BTN}
        onClick={onCancel}
        disabled={disabled}
        title="حذف ضبط"
        aria-label="حذف ضبط"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 6h18" />
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </svg>
      </button>
      <span
        className={cn("inline-flex shrink-0 items-center gap-1.5 text-sm tabular-nums", nearLimit ? "text-red-600" : "text-slate-900")}
        role="status"
        aria-live="polite"
        aria-label={`در حال ضبط صدا، ${formatDuration(elapsedMs)}`}
      >
        <span className="h-[7px] w-[7px] animate-pulse rounded-full bg-red-500" aria-hidden />
        <span dir="ltr">{formatDuration(elapsedMs)}</span>
        {showRemaining ? (
          <span className="whitespace-nowrap text-xs text-red-600">
            {remainingSec.toLocaleString("fa-IR")} ثانیه مانده
          </span>
        ) : null}
      </span>
      <div
        className={cn(
          "mx-auto flex h-7 min-w-0 max-w-[360px] flex-1 items-center justify-center rounded-full border px-2.5 py-1",
          nearLimit ? "border-red-500/15 bg-red-500/5" : "border-primary/10 bg-primary/5"
        )}
        ref={waveWrapRef}
      >
        <canvas ref={canvasRef} className="block h-[26px] w-full md:h-[30px]" aria-hidden />
      </div>
      {onStop ? (
        <button
          type="button"
          className={cn(BETA_BTN, "bg-red-100 text-red-600")}
          onClick={onStop}
          disabled={disabled}
          title="توقف برای شنیدن قبل از ارسال"
          aria-label="توقف برای شنیدن قبل از ارسال"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
            <rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}
