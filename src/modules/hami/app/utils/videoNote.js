/** پیام ویدیویی گرد (beta). نامِ فایل نشان می‌دهد که باید گرد نمایش داده شود. */
export const VIDEO_NOTE_MAX_MS = 60_000;
export const VIDEO_NOTE_PREFIX = "video-note-";

export function pickVideoNoteMimeType() {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) return "";
  const candidates = [
    "video/mp4;codecs=avc1,mp4a",
    "video/mp4",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) || "";
}

// اگر دوربین یک بار در این صفحه رد شد، دیگر حالت ویدیو پیشنهاد نمی‌شود تا ضبط صدا گیر نکند
let cameraBlocked = false;
export function markCameraBlocked() {
  cameraBlocked = true;
}

function cameraAllowedByPage() {
  try {
    const policy = document.permissionsPolicy || document.featurePolicy;
    if (policy?.allowsFeature) return policy.allowsFeature("camera");
  } catch {
    // ignore
  }
  return true;
}

export function canRecordVideoNote() {
  return (
    typeof window !== "undefined" &&
    !cameraBlocked &&
    typeof MediaRecorder !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    cameraAllowedByPage()
  );
}

export function videoNoteFile(blob) {
  const ext = String(blob.type).includes("mp4") ? "mp4" : "webm";
  return new File([blob], `${VIDEO_NOTE_PREFIX}${Date.now()}.${ext}`, { type: blob.type || `video/${ext}` });
}

export function isVideoNoteAttachment(att) {
  const name = String(att?.name || att?.filename || "");
  const base = name.startsWith("http") ? name.split("?")[0].split("/").pop() : name;
  return base.startsWith(VIDEO_NOTE_PREFIX);
}
