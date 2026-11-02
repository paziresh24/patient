/**
 * تشخیص WebKit اپل: همه‌ی مرورگرهای iOS (Safari، Chrome، ...) و Safari دسکتاپ.
 * iPadOS خودش را Macintosh معرفی می‌کند و فقط با maxTouchPoints قابل تشخیص است.
 */
export function isAppleWebKit() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true;
  return /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|Android/.test(ua);
}

function isSupported(type) {
  try {
    return MediaRecorder.isTypeSupported(type);
  } catch {
    return false;
  }
}

/**
 * فایل‌هایی که پخش مستقیمشان با <audio> در WebKit اپل قابل اعتماد نیست (بی‌صدا پخش می‌شوند)
 * @param {string} mimeType
 * @param {string} [url]
 */
export function needsPcmPlaybackOnApple(mimeType, url = "") {
  if (!isAppleWebKit()) return false;
  const base = String(mimeType || "").split(";")[0].trim().toLowerCase();
  if (base === "audio/webm" || base === "video/webm" || base === "audio/ogg") return true;
  const path = String(url).split("?")[0].toLowerCase();
  return path.endsWith(".webm") || path.endsWith(".ogg") || path.endsWith(".oga");
}

/**
 * قالب ضبط ویس.
 * Safari از 18.4 به بعد audio/webm را هم پشتیبانی می‌کند، پس iOSهای جدید WebM/Opus و
 * قدیمی‌ها MP4 ضبط می‌کردند (رفتار متفاوت بین آیفون‌ها). روی WebKit اپل همیشه audio/mp4 (AAC)
 * ضبط می‌شود که مسیر بومی خود اپل است و روی iOS، اندروید و ویندوز پخش می‌شود.
 * روی بقیه‌ی مرورگرها هم اگر AAC پشتیبانی شود همان انتخاب می‌شود؛ وگرنه WebM مثل قبل.
 * @returns {string} رشته‌ی خالی یعنی انتخاب را به مرورگر بسپار
 */
export function pickRecorderMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = isAppleWebKit()
    ? ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"]
    : // AAC در MP4 اگر مرورگر پشتیبانی کند (Chrome جدید)؛ WebM/Opus کروم در iOS بی‌صدا پخش می‌شد
      ["audio/mp4;codecs=mp4a.40.2", "audio/webm", "audio/webm;codecs=opus", "audio/ogg"];
  return candidates.find(isSupported) || "";
}

/**
 * MediaRecorder را متوقف می‌کند و تا رسیدن آخرین dataavailable (رویداد stop) صبر می‌کند.
 * Safari آخرین تکه‌ی کدشده را فقط هنگام stop تحویل می‌دهد؛ اگر زودتر blob ساخته شود یا
 * ترک میکروفون قبل از آن بسته شود، فایل ناقص/بی‌صدا ارسال می‌شود.
 */
export function stopRecorderAndWait(recorder, timeoutMs = 2000) {
  return new Promise((resolve) => {
    if (!recorder || recorder.state === "inactive") {
      resolve();
      return;
    }
    let timer = null;
    const done = () => {
      clearTimeout(timer);
      recorder.removeEventListener("stop", done);
      resolve();
    };
    timer = setTimeout(done, timeoutMs);
    recorder.addEventListener("stop", done);
    try {
      recorder.stop();
    } catch {
      done();
    }
  });
}
