import { fixMojibake } from "./fixMojibake";
import { downloadAttachmentFile } from "./fetchAttachmentBlob";
import { showErrorToast } from "./notifications";

const NON_DISPLAYABLE_IMAGE_EXTENSIONS = ["heic", "heif"];
const NON_DISPLAYABLE_IMAGE_MIMES = [
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
];

export function getAttachmentFileType(fileName, mimetype) {
  const mime = mimetype ? String(mimetype).toLowerCase() : "";
  if (mime && mime === "image/svg+xml") return "document";
  if (mime && NON_DISPLAYABLE_IMAGE_MIMES.includes(mime)) return "document";
  if (mime && mime.startsWith("image/")) return "image";
  if (mime && mime.startsWith("audio/")) return "audio";
  if (mime && mime.startsWith("video/")) return "video";
  if (!fileName) return "unknown";
  let filename = fileName;
  try {
    if (fileName.startsWith("http")) {
      const url = new URL(fileName);
      filename = url.pathname.split("/").pop();
    }
  } catch {
    filename = fileName;
  }
  const extension = (filename.split(".").pop() || "").toLowerCase();
  if (NON_DISPLAYABLE_IMAGE_EXTENSIONS.includes(extension)) return "document";
  if (["jpg", "jpeg", "png", "gif", "bmp", "webp"].includes(extension)) return "image";
  if (["mp3", "wav", "ogg", "aac", "flac", "m4a", "webm"].includes(extension)) return "audio";
  if (["mp4", "mov", "m4v", "ogv", "avi", "mkv"].includes(extension)) return "video";
  if (
    ["pdf", "zip", "rar", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "svg"].includes(extension)
  ) {
    return "document";
  }
  return "unknown";
}

export function isAudioAttachment(att) {
  if (!att) return false;
  return getAttachmentFileType(att.name || att.filename, att.mimetype) === "audio";
}

export function isAttachmentDownloadable(att) {
  if (!att) return false;
  const id = att.id;
  if (id != null && /^\d+$/.test(String(id)) && Number(id) > 0) return true;
  const candidate = att.url || att.name;
  if (!candidate || typeof candidate !== "string") return false;
  try {
    const parsed = new URL(candidate);
    return (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "blob:"
    );
  } catch {
    return false;
  }
}

export function getDownloadableAudioAttachments(message) {
  const attachments = Array.isArray(message?.attachments) ? message.attachments : [];
  return attachments.filter((att) => isAudioAttachment(att) && isAttachmentDownloadable(att));
}

export function getAttachmentDownloadName(attachment, fallback = "file") {
  let filename = attachment?.name || attachment?.filename || fallback;
  const candidateUrl = attachment?.url || attachment?.name;
  try {
    if (candidateUrl && typeof candidateUrl === "string") {
      const urlObj = new URL(candidateUrl);
      const pathParts = urlObj.pathname.split("/");
      const urlFilename = pathParts[pathParts.length - 1];
      if (urlFilename?.includes(".")) filename = urlFilename;
    }
  } catch {
    // keep filename
  }
  return fixMojibake(filename);
}

export async function downloadMessageAttachment(attachment, filename) {
  try {
    await downloadAttachmentFile(attachment, filename);
    return true;
  } catch {
    showErrorToast("دانلود فایل ممکن نبود.");
    return false;
  }
}
