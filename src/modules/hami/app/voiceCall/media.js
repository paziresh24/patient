/**
 * میکروفون، پیش از تماس.
 * اجازه‌ی میکروفون همین‌جا گرفته می‌شود تا اگر بسته است، تماسی زنگ نخورد و پیام روشن نشان داده شود.
 */

import { ensureNativeMicrophonePermission, isNativeCapacitorPlatform } from "../utils/nativeMediaPermissions";

/** تنظیمِ صدا برای گفت‌وگو: حذف پژواک، حذف نویز و تنظیم خودکار بلندی */
export const VOICE_AUDIO_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

export class MicError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function micErrorText(err) {
  const name = err?.name || err?.code || "";
  if (name === "insecure") return "تماس فقط روی نشانیِ امن (https) کار می‌کند.";
  if (name === "unsupported") return "این مرورگر تماس صوتی را پشتیبانی نمی‌کند.";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "دسترسی به میکروفون بسته است. از نوار نشانیِ مرورگر اجازه‌ی میکروفون را بدهید و دوباره امتحان کنید.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return "میکروفونی پیدا نشد. یک میکروفون یا هدست وصل کنید.";
  }
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") {
    return "میکروفون دستِ برنامه‌ی دیگری است. آن برنامه را ببندید و دوباره امتحان کنید.";
  }
  return "میکروفون در دسترس نیست.";
}

/** دوربین روشن نشد. تماس با صدا ادامه دارد، پس فقط یک خبر کوتاه */
export function cameraErrorText(err) {
  const name = err?.name || err?.code || "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "دسترسی به دوربین بسته است. تماس با صدا ادامه دارد.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return "دوربینی پیدا نشد. تماس با صدا ادامه دارد.";
  }
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") {
    return "دوربین دستِ برنامه‌ی دیگری است. تماس با صدا ادامه دارد.";
  }
  return "دوربین روشن نشد. تماس با صدا ادامه دارد.";
}

/**
 * اجازه‌ی میکروفون را می‌گیرد و فوراً رها می‌کند (چراغ میکروفون روشن نمی‌ماند).
 * خطا: MicError با متن فارسی.
 */
export async function preflightMicrophone() {
  if (isNativeCapacitorPlatform()) {
    if (!(await ensureNativeMicrophonePermission())) {
      throw new MicError("NotAllowedError", micErrorText({ name: "NotAllowedError" }));
    }
    return;
  }
  if (typeof window !== "undefined" && window.isSecureContext === false) {
    throw new MicError("insecure", micErrorText({ name: "insecure" }));
  }
  const md = typeof navigator !== "undefined" ? navigator.mediaDevices : null;
  if (!md?.getUserMedia) throw new MicError("unsupported", micErrorText({ name: "unsupported" }));
  let stream = null;
  try {
    stream = await md.getUserMedia({ audio: VOICE_AUDIO_CONSTRAINTS });
  } catch (err) {
    throw new MicError(err?.name || "unknown", micErrorText(err));
  } finally {
    stream?.getTracks().forEach((t) => t.stop());
  }
}
