/**
 * عکس HEIC/HEIF (قالب پیش‌فرض خیلی از گوشی‌ها) را به JPG تبدیل می‌کند، چون کروم و بیشتر
 * مرورگرها بازش نمی‌کنند: نه پیش‌نمایش و ویرایش کار می‌کند، نه گیرنده عکس را می‌بیند.
 * اول راه خود مرورگر امتحان می‌شود (سافاری بلد است)؛ ابزار تبدیل فقط همین‌جا و یک بار بار می‌شود.
 */
export function isHeicFile(file) {
  const t = String(file?.type || "").toLowerCase();
  if (t === "image/heic" || t === "image/heif" || t === "image/heic-sequence" || t === "image/heif-sequence") return true;
  return /\.(heic|heif)$/i.test(String(file?.name || ""));
}

function jpegName(name) {
  const base = String(name || "photo").replace(/\.(heic|heif)$/i, "");
  return `${base || "photo"}.jpg`;
}

async function viaBrowser(file) {
  if (typeof createImageBitmap !== "function") return null;
  try {
    const bmp = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    canvas.getContext("2d").drawImage(bmp, 0, 0);
    bmp.close?.();
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  } catch {
    return null;
  }
}

/** فایل JPG تازه برمی‌گرداند؛ اگر تبدیل نشد، همان فایل اصلی را */
export async function heicToJpeg(file) {
  if (!isHeicFile(file)) return file;
  let blob = await viaBrowser(file);
  if (!blob) {
    try {
      const { default: heic2any } = await import("heic2any");
      const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 });
      blob = Array.isArray(out) ? out[0] : out;
    } catch (err) {
      console.error("HEIC convert failed:", err);
      return file;
    }
  }
  if (!blob) return file;
  return new File([blob], jpegName(file.name), { type: "image/jpeg", lastModified: file.lastModified || Date.now() });
}
