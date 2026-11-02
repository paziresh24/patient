/**
 * پخش بیپ بسیار ریز برای اعلان پیام جدید از سایر کاربران
 * از Web Audio API استفاده می‌کند، بدون نیاز به فایل صوتی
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

// موقتاً خاموش: بوقِ پیام تازه بی‌دلیل هم پخش می‌شد (یادداشت داخلی، پیام سیستمی،
// گفت‌وگوی دیگران). تا وقتی صدا با قاعده‌ی شمارشِ خوانده‌نشده‌ها یکی نشده، پخش نمی‌شود.
const BEEP_ENABLED = false;

export function playNewMessageBeep() {
  if (!BEEP_ENABLED) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === "suspended") ctx.resume();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, ctx.currentTime);
    oscillator.frequency.setValueAtTime(660, ctx.currentTime + 0.04);

    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.06, ctx.currentTime + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.1);
  } catch (_) {
    // ساکت در صورت خطا
  }
}
