/**
 * زنگ تماس با Web Audio — فایل صوتی جدا لازم نیست.
 *
 * دو نکته‌ی مرورگر:
 * - مرورگر تا اولین کلیک کاربر اجازه‌ی پخش صدا نمی‌دهد. با اولین کلیک یا کلید، صدا باز می‌شود
 *   تا زنگِ تماسِ بعدی شنیده شود.
 * - زمان‌سنج‌ها در زبانه‌ی پنهان کند می‌شوند (تا یک بار در دقیقه). برای همین همه‌ی بوق‌ها از اول
 *   روی ساعتِ خودِ صدا زمان‌بندی می‌شوند، نه با setInterval.
 */

let ctx = null;
/** @type {GainNode | null} */
let master = null;
let unlockInstalled = false;

function getContext() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx || ctx.state === "closed") {
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

/** باید از داخل یک کلیک صدا زده شود. صدای صفحه را برای زنگ و صدای طرف مقابل باز می‌کند */
export function unlockAudio() {
  const ac = getContext();
  if (!ac) return;
  try {
    // یک نمونه‌ی بی‌صدا، برای Safari که فقط resume کافی نیست
    const buf = ac.createBuffer(1, 1, 22050);
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(ac.destination);
    src.start(0);
  } catch {
    // ignore
  }
}

/** با اولین تعامل کاربر با صفحه، صدا باز می‌شود */
export function installAudioUnlock() {
  if (unlockInstalled || typeof window === "undefined") return;
  unlockInstalled = true;
  const events = ["pointerdown", "keydown", "touchend"];
  let pending = null;
  // not inside the tap itself: creating the AudioContext blocks the page for ~100ms, and the first
  // tap is usually the one opening a chat. Chrome keeps the page's user activation, so a moment later
  // still unlocks the sound.
  const handler = () => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      unlockAudio();
      if (ctx && ctx.state === "running") {
        events.forEach((e) => window.removeEventListener(e, handler, true));
      }
    }, 1000);
  };
  events.forEach((e) => window.addEventListener(e, handler, true));
}

export function isAudioLocked() {
  return !ctx || ctx.state !== "running";
}

function beep(ac, out, start, freq, length, volume) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.02);
  gain.gain.setValueAtTime(volume, start + length - 0.05);
  gain.gain.linearRampToValueAtTime(0, start + length);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/**
 * @param {"incoming" | "outgoing"} kind
 * @param {number} [durationMs] چقدر زنگ بزند. بعدش خودش ساکت می‌شود
 */
export function startRingtone(kind = "incoming", durationMs = 60000) {
  stopRingtone();
  const ac = getContext();
  if (ac) {
    master = ac.createGain();
    master.gain.value = 1;
    master.connect(ac.destination);
    const period = kind === "incoming" ? 2 : 3;
    const t0 = ac.currentTime + 0.05;
    const count = Math.max(1, Math.ceil(durationMs / 1000 / period));
    for (let i = 0; i < count; i += 1) {
      const t = t0 + i * period;
      if (kind === "incoming") {
        beep(ac, master, t, 880, 0.35, 0.18);
        beep(ac, master, t + 0.45, 660, 0.35, 0.18);
      } else {
        beep(ac, master, t, 440, 1.0, 0.07);
      }
    }
  }
  if (kind === "incoming" && typeof navigator !== "undefined" && navigator.vibrate) {
    try {
      navigator.vibrate([400, 300, 400, 300, 400]);
    } catch {
      // ignore
    }
  }
}

export function stopRingtone() {
  if (master) {
    try {
      master.gain.value = 0;
      master.disconnect();
    } catch {
      // ignore
    }
    master = null;
  }
  if (typeof navigator !== "undefined" && navigator.vibrate) {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
}
