/**
 * زنگ کوتاه و ملایم برای اعلان سروری — قابل تشخیص از بیپ پیام جدید، حجم کم
 */
let audioContext = null;

function getAudioContext() {
  if (audioContext) return audioContext;
  if (typeof window === "undefined" || !window.AudioContext) return null;
  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return null;
  }
  return audioContext;
}

function scheduleTone(ctx, freq, startTime, durationSec, peakGain) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, startTime);
  osc.connect(gain);
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0008, startTime + durationSec);
  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.03);
}

/** آخرین پخش — برای جلوگیری از پشت‌سرهم شدن صدا در burst */
let lastChimeAt = 0;
const MIN_GAP_MS = 320;

export function playExternalAlertChime() {
  if (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (now - lastChimeAt < MIN_GAP_MS) return;
  lastChimeAt = now;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === "suspended") void ctx.resume();

    const t0 = ctx.currentTime;
    /* دو نت آرام (سل — می بزرگ) با ولوم پایین‌تر از بیپ پیام */
    scheduleTone(ctx, 587.33, t0, 0.16, 0.042);
    scheduleTone(ctx, 783.99, t0 + 0.09, 0.2, 0.034);
  } catch {
    /* noop */
  }
}
