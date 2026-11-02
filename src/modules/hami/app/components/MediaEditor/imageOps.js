// عملیات تصویر سمت کاربر برای ویرایشگر پیش از ارسال (فقط canvas، بدون کتابخانه)

export const MAX_EDGE = 4096;

// فایل‌هایی که باید با کیفیت اصلی و بدون فشرده‌سازی بروند
const KEEP_ORIGINAL = new WeakSet();
export function isKeepOriginal(file) {
  return !!file && typeof file === "object" && KEEP_ORIGINAL.has(file);
}
export function setKeepOriginal(file, value) {
  if (!file || typeof file !== "object") return;
  if (value) KEEP_ORIGINAL.add(file);
  else KEEP_ORIGINAL.delete(file);
}

// پوشیده (اسپویلر): نام فایل با SPOILER_ شروع می‌شود و گیرنده آن را محو می‌بیند
export const SPOILER_PREFIX = "SPOILER_";
export function isSpoilerFile(file) {
  return String(file?.name || "").toUpperCase().startsWith(SPOILER_PREFIX);
}
export function withSpoiler(file, on) {
  if (!file || isSpoilerFile(file) === !!on) return file;
  const name = on ? SPOILER_PREFIX + file.name : file.name.slice(SPOILER_PREFIX.length);
  const next = new File([file], name, { type: file.type, lastModified: file.lastModified });
  setKeepOriginal(next, isKeepOriginal(file));
  return next;
}

const IMAGE_EXT = ["jpg", "jpeg", "png", "webp", "bmp", "heic", "heif", "avif"];
export function isImageLike(file) {
  const t = file?.type || "";
  if (t.startsWith("image/")) return true;
  const ext = (file?.name?.split(".").pop() || "").toLowerCase();
  return IMAGE_EXT.includes(ext) || ext === "gif" || ext === "svg";
}
export function isVideoLike(file) {
  return (file?.type || "").startsWith("video/");
}
// گیف و svg ویرایش نمی‌شوند تا انیمیشن یا برداری‌بودن از دست نرود
export function isEditableImage(file) {
  if (!isImageLike(file)) return false;
  const t = (file.type || "").toLowerCase();
  const ext = (file.name?.split(".").pop() || "").toLowerCase();
  return !/gif|svg/.test(t) && ext !== "gif" && ext !== "svg";
}

export function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function fitScale(w, h, max) {
  const long = Math.max(w, h);
  return long > max ? max / long : 1;
}

function loadViaImg(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ src: img, w: img.naturalWidth, h: img.naturalHeight, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode failed"));
    };
    img.src = url;
  });
}

// سقف امن برای گوشی‌ها: مرورگر گوشی روی عکس‌های خیلی بزرگ (دوربین‌های ۵۰ و ۱۰۸ مگاپیکسلی)
// گاهی تصویرِ سیاه برمی‌گرداند، بی‌آنکه خطا بدهد. پس عکس از همان اول کوچک باز می‌شود
// و نتیجه بررسی می‌شود که سیاهِ کامل نباشد.
export const SAFE_EDGE = 3000;

/** آیا کل تصویر سیاه است؟ (نشانه‌ی شکستِ بی‌صدای مرورگر) */
export function isBlankCanvas(c) {
  try {
    const p = makeCanvas(16, 16);
    const ctx = p.getContext("2d");
    ctx.drawImage(c, 0, 0, 16, 16);
    const { data } = ctx.getImageData(0, 0, 16, 16);
    for (let k = 0; k < data.length; k += 4) {
      if (data[k] > 6 || data[k + 1] > 6 || data[k + 2] > 6) return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function readSize(file) {
  const r = await loadViaImg(file);
  URL.revokeObjectURL(r.url);
  return { w: r.w, h: r.h };
}

// گزارش ریزِ باز کردن عکس، فقط وقتی ?mediadebug=1 روشن شده (برای پیدا کردن خرابی روی گوشی)
// برای خاموش کردن روی همان دستگاه: ?mediadebug=0
export const MEDIA_DEBUG = (() => {
  try {
    const q = new URLSearchParams(window.location.search).get("mediadebug");
    if (q === "1") localStorage.setItem("hami_media_debug", "1");
    if (q === "0") localStorage.removeItem("hami_media_debug");
    return localStorage.getItem("hami_media_debug") === "1";
  } catch {
    return false;
  }
})();
export const mediaLog = [];
export function mlog(msg) {
  if (!MEDIA_DEBUG) return;
  mediaLog.push(`${(performance.now() / 1000).toFixed(1)} ${msg}`);
  if (mediaLog.length > 60) mediaLog.shift();
  window.dispatchEvent(new Event("hami-media-log"));
}

async function tryDecode(file, max, mode) {
  const t0 = performance.now();
  try {
    const c = await tryDecodeInner(file, max, mode);
    mlog(`ok ${mode} max${max} -> ${c.width}x${c.height} ${Math.round(performance.now() - t0)}ms`);
    return c;
  } catch (err) {
    mlog(`FAIL ${mode} max${max}: ${err?.message || err} ${Math.round(performance.now() - t0)}ms`);
    throw err;
  }
}

async function tryDecodeInner(file, max, mode) {
  let w;
  let h;
  let src;
  let url = null;
  let bitmap = null;
  if (mode === "bitmap") {
    if (typeof createImageBitmap !== "function") throw new Error("no bitmap");
    const size = await readSize(file);
    mlog(`size ${size.w}x${size.h}`);
    const s = fitScale(size.w, size.h, max);
    const opts = { imageOrientation: "from-image" };
    if (s < 1) {
      opts.resizeWidth = Math.max(1, Math.round(size.w * s));
      opts.resizeHeight = Math.max(1, Math.round(size.h * s));
      opts.resizeQuality = "high";
    }
    bitmap = await createImageBitmap(file, opts);
    src = bitmap;
    w = bitmap.width;
    h = bitmap.height;
  } else {
    const r = await loadViaImg(file);
    try {
      await r.src.decode?.();
    } catch (e) {
      mlog(`img.decode FAIL: ${e?.message || e}`);
    }
    src = r.src;
    w = r.w;
    h = r.h;
    url = r.url;
  }
  const s = fitScale(w, h, max);
  const c = makeCanvas(w * s, h * s);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  if (bitmap?.close) bitmap.close();
  if (url) URL.revokeObjectURL(url);
  if (isBlankCanvas(c)) {
    let kind = "black";
    try {
      kind = c.getContext("2d").getImageData(0, 0, 1, 1).data[3] === 0 ? "transparent" : "black";
    } catch {
      // ignore
    }
    throw new Error(`blank-${kind}`);
  }
  return c;
}

/** فایل را با جهت درست EXIF روی canvas می‌آورد، حداکثر max پیکسل؛ اگر نتیجه سیاه بود، راه دیگر و اندازه‌ی کوچک‌تر */
// نوع واقعی فایل از روی چند بایت اول؛ گاهی پسوند jpg است ولی محتوا چیز دیگری است
function sniffType(u8) {
  const hex = (a, b) => Array.from(u8.slice(a, b), (x) => x.toString(16).padStart(2, "0")).join("");
  if (hex(0, 3) === "ffd8ff") return "image/jpeg";
  if (hex(0, 4) === "89504e47") return "image/png";
  if (hex(0, 4) === "52494646" && hex(8, 12) === "57454250") return "image/webp";
  if (hex(4, 8) === "66747970") {
    const brand = String.fromCharCode(...u8.slice(8, 12));
    if (/avif|avis/.test(brand)) return "image/avif";
    if (/hei|mif1|msf1|heix|hevc/.test(brand)) return "image/heic";
  }
  if (hex(0, 3) === "474946") return "image/gif";
  return "";
}

// کل فایل یک بار در حافظه کپی می‌شود؛ روی بعضی گوشی‌ها فایلِ انتخاب‌شده از گالری
// مستقیم خوب خوانده نمی‌شود ولی کپی‌اش چرا
async function memoryCopy(file) {
  const buf = await file.arrayBuffer();
  const u8 = new Uint8Array(buf);
  const hex = (arr) => Array.from(arr, (x) => x.toString(16).padStart(2, "0")).join(" ");
  const sniffed = sniffType(u8);
  mlog(`bytes ${u8.length}/${file.size} head=${hex(u8.slice(0, 12))} tail=${hex(u8.slice(-4))} sniff=${sniffed || "?"}`);
  return { blob: new Blob([buf], { type: sniffed || file.type || "image/jpeg" }), sniffed };
}

/** فایل را با جهت درست EXIF روی canvas می‌آورد، حداکثر max پیکسل؛ اگر نتیجه سیاه بود، راه دیگر و اندازه‌ی کوچک‌تر */
export async function loadImageCanvas(file, max = MAX_EDGE) {
  const first = Math.min(max, SAFE_EDGE);
  let copy = null;
  try {
    copy = (await memoryCopy(file)).blob;
  } catch (err) {
    mlog(`copy FAIL: ${err?.message || err}`);
  }
  const tries = [];
  if (copy) tries.push([copy, first, "bitmap"], [copy, first, "img"]);
  tries.push([file, first, "bitmap"], [file, first, "img"]);
  if (copy) tries.push([copy, Math.min(first, 1600), "img"]);
  let lastErr;
  for (const [src, m, mode] of tries) {
    try {
      return await tryDecode(src, m, mode);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("decode failed");
}

export function scaledCopy(src, max) {
  const s = fitScale(src.width, src.height, max);
  if (s === 1) return cloneCanvas(src);
  const c = makeCanvas(src.width * s, src.height * s);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export function cloneCanvas(src) {
  const c = makeCanvas(src.width, src.height);
  c.getContext("2d").drawImage(src, 0, 0);
  return c;
}

/** چرخش ۹۰ درجه؛ dir=1 ساعتگرد، ‎-1 پادساعتگرد */
export function rotateCanvas(src, dir = -1) {
  const c = makeCanvas(src.height, src.width);
  const ctx = c.getContext("2d");
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((dir * Math.PI) / 2);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

export function cropCanvas(src, r) {
  const x = Math.max(0, Math.round(r.x));
  const y = Math.max(0, Math.round(r.y));
  const w = Math.min(src.width - x, Math.round(r.w));
  const h = Math.min(src.height - y, Math.round(r.h));
  const c = makeCanvas(w, h);
  c.getContext("2d").drawImage(src, x, y, w, h, 0, 0, w, h);
  return c;
}

/** نسخه‌ی شطرنجی با بلوک‌های درشت؛ پیکسل اصلی برنمی‌گردد */
export function pixelatedCopy(src, block) {
  const sw = Math.max(1, Math.ceil(src.width / block));
  const sh = Math.max(1, Math.ceil(src.height / block));
  const small = makeCanvas(sw, sh);
  const sctx = small.getContext("2d");
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(src, 0, 0, sw, sh);
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, sw * block, sh * block);
  return c;
}

/** سطح‌بندی خودکار: صدک ۰.۵ و ۹۹.۵ روشنایی */
export function computeAutoLevels(src) {
  const probe = scaledCopy(src, 512);
  const { data } = probe.getContext("2d").getImageData(0, 0, probe.width, probe.height);
  const hist = new Uint32Array(256);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    const l = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    hist[l] += 1;
    n += 1;
  }
  const cut = n * 0.005;
  let lo = 0;
  let acc = 0;
  while (lo < 255 && acc + hist[lo] <= cut) acc += hist[lo++];
  let hi = 255;
  acc = 0;
  while (hi > 0 && acc + hist[hi] <= cut) acc += hist[hi--];
  if (hi - lo < 32) return { lo: 0, hi: 255 };
  // کشش بیش از حد تصویرهای یکدست را خراب می‌کند
  if (hi - lo < 170) {
    const mid = (lo + hi) / 2;
    lo = Math.max(0, Math.round(mid - 85));
    hi = Math.min(255, lo + 170);
  }
  return { lo, hi };
}

/** نور، کنتراست، سطح‌بندی و وضوح روی یک نسخه‌ی تازه */
export function applyAdjust(src, { brightness = 0, contrast = 0, sharpness = 0, levels = null }) {
  const c = cloneCanvas(src);
  const ctx = c.getContext("2d");
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const lo = levels?.lo ?? 0;
  const hi = levels?.hi ?? 255;
  const cv = contrast * 2.55;
  const f = (259 * (cv + 255)) / (255 * (259 - cv));
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v += 1) {
    let x = ((v - lo) * 255) / Math.max(1, hi - lo);
    x += brightness * 1.28;
    x = f * (x - 128) + 128;
    lut[v] = x;
  }
  for (let i = 0; i < d.length; i += 4) {
    d[i] = lut[d[i]];
    d[i + 1] = lut[d[i + 1]];
    d[i + 2] = lut[d[i + 2]];
  }
  if (sharpness > 0) sharpen(d, c.width, c.height, sharpness / 100);
  ctx.putImageData(img, 0, 0);
  return c;
}

// unsharp ساده با میانگین ۳×۳
function sharpen(d, w, h, amount) {
  const src = new Uint8ClampedArray(d);
  const row = w * 4;
  const k = amount * 1.5;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * row + x * 4;
      for (let ch = 0; ch < 3; ch += 1) {
        const p = i + ch;
        const sum =
          src[p - row - 4] + src[p - row] + src[p - row + 4] +
          src[p - 4] + src[p] + src[p + 4] +
          src[p + row - 4] + src[p + row] + src[p + row + 4];
        d[p] = src[p] + k * (src[p] - sum / 9);
      }
    }
  }
}

/** canvas را به File با همان نام برمی‌گرداند */
export function canvasToFile(canvas, original) {
  const t = (original?.type || "").toLowerCase();
  const type = t === "image/png" || t === "image/webp" ? t : "image/jpeg";
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("encode failed"));
          return;
        }
        resolve(
          new File([blob], original?.name || "image.jpg", {
            type: blob.type || type,
            lastModified: Date.now(),
          })
        );
      },
      type,
      0.92
    );
  });
}
