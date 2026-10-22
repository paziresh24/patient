import { useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import ToolSession from "./ToolSession";
import { heicToJpeg } from "../../utils/heicToJpeg";
import VideoSession from "./VideoSession";
import {
  isEditableImage,
  isImageLike,
  isVideoLike,
  isKeepOriginal,
  setKeepOriginal,
  isSpoilerFile,
  withSpoiler,
  loadImageCanvas,
  MEDIA_DEBUG,
  mediaLog,
  mlog,
} from "./imageOps";
import classNames from "@/common/utils/classNames";

// ویرایشگر همیشه تیره است (مثل تلگرام)
const DESK = "min-[900px]:mx-auto min-[900px]:w-full min-[900px]:max-w-[640px] min-[900px]:rounded-[14px]";
const TAP = "[-webkit-tap-highlight-color:transparent]";
const ICON_BTN = `cursor-pointer rounded-[10px] border-0 bg-transparent px-2.5 py-2 text-[15px] ${TAP}`;
const PILL = `inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[18px] border-0 bg-white/[.12] px-3.5 py-[7px] text-[13px] disabled:opacity-[.35] ${TAP}`;
const PILL_SMALL = "px-2.5 py-[5px] text-xs";
const TOOL_BTN = `flex min-w-[52px] cursor-pointer flex-col items-center gap-[3px] rounded-[10px] border-0 bg-transparent px-1 py-1.5 text-xs disabled:cursor-default disabled:opacity-30 ${TAP}`;
const NAV = `absolute top-1/2 z-[2] h-10 w-10 -translate-y-1/2 cursor-pointer rounded-full border-0 bg-black/45 text-[26px] leading-none [@media(hover:none)]:hidden ${TAP}`;
const THUMB_MEDIA = "pointer-events-none block h-full w-full object-cover";

const TOOLS = [
  { id: "crop", label: "برش", icon: "M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2" },
  { id: "draw", label: "کشیدن", icon: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" },
  { id: "blur", label: "محو", icon: "M3 3h4v4H3zM10 3h4v4h-4zM17 3h4v4h-4zM3 10h4v4H3zM17 10h4v4h-4zM3 17h4v4H3zM10 17h4v4h-4zM17 17h4v4h-4z" },
  { id: "adjust", label: "نور", icon: "M12 3v2M12 19v2M5 5l1.4 1.4M17.6 17.6L19 19M3 12h2M19 12h2M5 19l1.4-1.4M17.6 6.4L19 5M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" },
];

const EYE_OFF = "M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.5M6.6 6.6C4.4 8 2.8 10.2 2 12c1 2.5 5 7 10 7 1.6 0 3-.4 4.3-1.1";
const VIDEO_ICON = "M4 6h11a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM16 10l5-3v10l-5-3";

// پیش‌نمایش هر فایل. عکس را خودمان باز می‌کنیم و یک نسخه‌ی کوچک (حداکثر ۲۰۴۸) برای نمایش
// می‌سازیم؛ این‌طور روی گوشی با عکس‌های بزرگ هم بی‌صدا سیاه نمی‌ماند. اگر مرورگر بازش نکرد
// (مثل HEIC)، یک بار تبدیل به JPG امتحان می‌شود؛ اگر باز هم نشد، null یعنی «پیش‌نمایش ممکن نیست».
// نتیجه برای هر فایل یک بار ساخته و نگه داشته می‌شود.
const previewCache = new WeakMap();
const PREVIEW_MAX = 2048;

async function decodeToPreview(blob) {
  const c = await loadImageCanvas(blob, PREVIEW_MAX);
  const out = await new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.85));
  if (!out) throw new Error("encode");
  return URL.createObjectURL(out);
}

function buildPreview(file) {
  if (previewCache.has(file)) return previewCache.get(file);
  mlog(`file ${file?.name} | ${file?.type || "-"} | ${Math.round((file?.size || 0) / 1024)}KB`);
  const p = (async () => {
    if (isVideoLike(file)) return URL.createObjectURL(file);
    if (!isImageLike(file)) return null;
    if (!isEditableImage(file)) return URL.createObjectURL(file); // گیف و svg همان‌طور
    try {
      return await decodeToPreview(file);
    } catch {
      try {
        const jpg = await heicToJpeg(file);
        if (jpg !== file) return await decodeToPreview(jpg);
      } catch {
        // تبدیل هم نشد
      }
      return null;
    }
  })();
  previewCache.set(file, p);
  return p;
}

function useObjectUrls(files) {
  const [ready, setReady] = useState(() => new Map());
  useEffect(() => {
    let alive = true;
    files.forEach((f) => {
      buildPreview(f).then((u) => {
        if (!alive) return;
        setReady((prev) => {
          if (prev.get(f) === u) return prev;
          const next = new Map(prev);
          next.set(f, u);
          return next;
        });
      });
    });
    return () => {
      alive = false;
    };
  }, [files]);
  // undefined = هنوز در حال آماده شدن، null = پیش‌نمایش ممکن نیست
  const urls = files.map((f) => (ready.has(f) ? ready.get(f) : undefined));
  return [urls, () => {}];
}

function MediaDebugPanel({ url }) {
  const [, bump] = useState(0);
  const [info, setInfo] = useState("");
  useEffect(() => {
    const on = () => bump((n) => n + 1);
    window.addEventListener("hami-media-log", on);
    return () => window.removeEventListener("hami-media-log", on);
  }, []);
  useEffect(() => {
    const id = setInterval(() => {
      const im = document.querySelector(".media-editor .me-main");
      let tex = "?";
      try {
        const gl = document.createElement("canvas").getContext("webgl");
        tex = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : "noGL";
      } catch {
        tex = "err";
      }
      const r = im?.getBoundingClientRect();
      setInfo(
        `img ${im ? `${im.naturalWidth}x${im.naturalHeight} complete=${im.complete} box=${Math.round(r.width)}x${Math.round(r.height)}` : "none"} | url=${String(url || url === null ? url : "undefined").slice(0, 16)} | dpr=${window.devicePixelRatio} tex=${tex} | ${navigator.userAgent.slice(0, 90)}`
      );
    }, 800);
    return () => clearInterval(id);
  }, [url]);
  return (
    <pre className="absolute inset-x-1.5 top-[52px] z-50 m-0 max-h-[45%] overflow-auto whitespace-pre-wrap break-all bg-yellow-300/90 p-1.5 font-mono text-[10px] leading-[1.35] text-black" dir="ltr">
      {info}
      {String.fromCharCode(10)}
      {mediaLog.join(String.fromCharCode(10))}
    </pre>
  );
}

function moveItem(arr, from, to) {
  const next = arr.slice();
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

/**
 * پیش‌نمایش و ویرایش تمام‌صفحه پیش از ارسال (شبیه تلگرام)
 * files و index از والد می‌آیند؛ هر تغییر با onFilesChange برمی‌گردد.
 */
export default function MediaEditor({
  files,
  index,
  onIndexChange,
  onFilesChange,
  onClose,
  onAddMore,
  maxFiles = 10,
  caption,
  onCaptionChange,
  onSend,
  sending = false,
  compressionEnabled = true,
}) {
  const [tool, setTool] = useState(null);
  const [, bump] = useState(0);
  const [urls] = useObjectUrls(files);
  const cur = Math.min(Math.max(0, index), files.length - 1);
  const file = files[cur];
  const editable = isEditableImage(file) && !!urls[cur];
  const isVideo = isVideoLike(file);
  // پوشیده فقط برای عکس؛ سمت گیرنده فعلاً فقط عکس را محو نشان می‌دهد
  const canSpoiler = isImageLike(file);

  const go = useCallback(
    (delta) => {
      const n = cur + delta;
      if (n >= 0 && n < files.length) onIndexChange(n);
    },
    [cur, files.length, onIndexChange]
  );

  useEffect(() => {
    const onKey = (e) => {
      if (tool) return;
      if (e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA") return;
      if (e.key === "Escape") onClose();
      // در راست‌به‌چپ، بعدی سمت چپ است
      if (e.key === "ArrowLeft") go(1);
      if (e.key === "ArrowRight") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tool, go, onClose]);

  // کشیدن انگشت روی تصویر بزرگ برای رفتن به بعدی و قبلی
  const swipeRef = useRef(null);
  const onStageDown = (e) => {
    swipeRef.current = { x: e.clientX, y: e.clientY };
  };
  const onStageUp = (e) => {
    const s = swipeRef.current;
    swipeRef.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y)) go(dx > 0 ? 1 : -1);
  };

  const removeCurrent = () => {
    const next = files.filter((_, i) => i !== cur);
    onFilesChange(next);
    if (!next.length) onClose();
    else onIndexChange(Math.min(cur, next.length - 1));
  };

  const toggleOriginal = () => {
    setKeepOriginal(file, !isKeepOriginal(file));
    bump((n) => n + 1);
  };

  const onToolDone = (edited) => {
    setKeepOriginal(edited, isKeepOriginal(file));
    const next = withSpoiler(edited, isSpoilerFile(file));
    onFilesChange(files.map((f, i) => (i === cur ? next : f)));
    setTool(null);
  };

  const toggleSpoiler = () => {
    const next = withSpoiler(file, !isSpoilerFile(file));
    onFilesChange(files.map((f, i) => (i === cur ? next : f)));
  };

  // جابه‌جایی بندانگشتی‌ها با نگه‌داشتن و کشیدن
  const stripRef = useRef(null);
  const dragRef = useRef(null);
  const [drag, setDrag] = useState(null); // { from, over }

  useEffect(() => {
    const el = stripRef.current;
    if (!el) return undefined;
    const block = (e) => {
      if (dragRef.current?.active) e.preventDefault();
    };
    el.addEventListener("touchmove", block, { passive: false });
    return () => el.removeEventListener("touchmove", block);
  }, []);

  const overIndexAt = (clientX) => {
    const kids = Array.from(stripRef.current?.querySelectorAll("[data-thumb]") || []);
    let best = 0;
    let dist = Infinity;
    kids.forEach((k, i) => {
      const r = k.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - clientX);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    return best;
  };

  const onThumbDown = (i) => (e) => {
    const st = { i, x: e.clientX, y: e.clientY, active: false, pointerId: e.pointerId, el: e.currentTarget, moved: false };
    st.timer = setTimeout(() => {
      st.active = true;
      st.el.setPointerCapture?.(st.pointerId);
      setDrag({ from: i, over: i });
    }, 260);
    dragRef.current = st;
  };
  const onThumbMove = (e) => {
    const st = dragRef.current;
    if (!st) return;
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    if (!st.active) {
      if (Math.hypot(dx, dy) > 8) {
        st.moved = true;
        // با موس بی‌درنگ کشیدن شروع شود، با لمس یعنی اسکرول
        if (e.pointerType === "mouse") {
          clearTimeout(st.timer);
          st.active = true;
          st.el.setPointerCapture?.(st.pointerId);
          setDrag({ from: st.i, over: st.i });
        } else {
          clearTimeout(st.timer);
          dragRef.current = null;
        }
      }
      return;
    }
    setDrag((d) => (d ? { ...d, over: overIndexAt(e.clientX) } : d));
  };
  const onThumbUp = (i) => () => {
    const st = dragRef.current;
    dragRef.current = null;
    if (!st) return;
    clearTimeout(st.timer);
    if (st.active) {
      if (drag && drag.from !== drag.over) {
        const curFile = files[cur];
        const next = moveItem(files, drag.from, drag.over);
        onFilesChange(next);
        onIndexChange(next.indexOf(curFile));
      }
      setDrag(null);
      return;
    }
    if (!st.moved) onIndexChange(i);
  };

  const order = drag ? moveItem(files.map((_, i) => i), drag.from, drag.over) : files.map((_, i) => i);

  if (!file) return null;

  const body = (
    <div
      className="media-editor fixed inset-0 z-[10080] flex select-none flex-col overscroll-contain bg-black pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-white [-webkit-user-select:none]"
      dir="rtl"
      role="dialog"
      aria-modal="true"
    >
      {tool === "video" && isVideo ? (
        <VideoSession key={`${cur}-video`} file={file} onDone={onToolDone} onCancel={() => setTool(null)} />
      ) : tool && editable ? (
        <ToolSession key={`${cur}-${tool}`} file={file} tool={tool} onDone={onToolDone} onCancel={() => setTool(null)} />
      ) : (
        <>
          <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 px-2">
            <button type="button" className={ICON_BTN} onClick={onClose} aria-label="بستن">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
            <span className="text-[15px] font-semibold">
              {(cur + 1).toLocaleString("fa-IR")} از {files.length.toLocaleString("fa-IR")}
            </span>
            {isImageLike(file) && compressionEnabled ? (
              <button
                type="button"
                className={classNames(PILL, PILL_SMALL, isKeepOriginal(file) && "bg-primary")}
                onClick={toggleOriginal}
                aria-pressed={isKeepOriginal(file)}
              >
                کیفیت اصلی
              </button>
            ) : (
              <span />
            )}
          </div>

          {MEDIA_DEBUG && <MediaDebugPanel url={urls[cur]} />}
          <div
            className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center overflow-hidden"
            onPointerDown={onStageDown} onPointerUp={onStageUp}>
            {cur > 0 && (
              <button type="button" className={`${NAV} start-2.5`} onClick={() => go(-1)} aria-label="قبلی">
                ›
              </button>
            )}
            {(isImageLike(file) || isVideoLike(file)) && urls[cur] === undefined ? (
              <div className="text-center text-sm text-white/60" aria-label="در حال آماده‌سازی">
                <span className="inline-block h-[34px] w-[34px] animate-[spin_.8s_linear_infinite] rounded-full border-[3px] border-white/25 border-t-white" />
              </div>
            ) : isImageLike(file) && urls[cur] ? (
              <img className={classNames("me-main pointer-events-none max-h-full max-w-full object-contain", isSpoilerFile(file) && "[filter:blur(18px)_brightness(.85)]")} src={urls[cur]} alt="" draggable={false} />
            ) : isVideoLike(file) && urls[cur] ? (
              <video className="me-main pointer-events-auto max-h-full max-w-full object-contain" src={urls[cur]} controls playsInline />
            ) : (
              <div className="flex max-w-[80%] flex-col items-center gap-2.5 break-all text-center text-sm text-white/60">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                <span>{file.name}</span>
                {isImageLike(file) && <span className="max-w-[240px] text-xs opacity-75">پیش‌نمایش این عکس ممکن نیست، ولی فرستاده می‌شود.</span>}
              </div>
            )}
            {cur < files.length - 1 && (
              <button type="button" className={`${NAV} end-2.5`} onClick={() => go(1)} aria-label="بعدی">
                ‹
              </button>
            )}
          </div>

          <div className={classNames("flex shrink-0 justify-around px-1 py-1.5", DESK)}>
            {isVideo ? (
              <button type="button" className={TOOL_BTN} onClick={() => setTool("video")}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d={VIDEO_ICON} />
                </svg>
                <span>برش و کیفیت</span>
              </button>
            ) : TOOLS.map((t) => (
              <button key={t.id} type="button" className={TOOL_BTN} disabled={!editable} onClick={() => setTool(t.id)}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d={t.icon} />
                </svg>
                <span>{t.label}</span>
              </button>
            ))}
            {canSpoiler && (
              <button
                type="button"
                className={classNames(TOOL_BTN, isSpoilerFile(file) && "text-primary")}
                onClick={toggleSpoiler}
                aria-pressed={isSpoilerFile(file)}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d={EYE_OFF} />
                </svg>
                <span>پوشیده</span>
              </button>
            )}
            <button type="button" className={classNames(TOOL_BTN, "text-red-400")} onClick={removeCurrent}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
              </svg>
              <span>حذف</span>
            </button>
          </div>

          <div
            className={classNames("flex shrink-0 touch-pan-x gap-1.5 overflow-x-auto px-3 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", DESK)}
            ref={stripRef}
          >
            {order.map((fi, pos) => {
              const f = files[fi];
              const u = urls[fi];
              return (
                <button
                  type="button"
                  key={`${fi}-${f.name}-${f.size}`}
                  data-thumb
                  className={classNames(
                    "relative h-[52px] w-[52px] shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 border-transparent bg-white/[.12] p-0 transition-[transform,opacity] duration-150 [-webkit-touch-callout:none]",
                    fi === cur && "border-primary",
                    drag?.from === fi && "scale-[1.12] opacity-[.85]"
                  )}
                  onPointerDown={onThumbDown(fi)}
                  onPointerMove={onThumbMove}
                  onPointerUp={onThumbUp(fi)}
                  onPointerCancel={onThumbUp(fi)}
                  onContextMenu={(e) => e.preventDefault()}
                  aria-label={`فایل ${pos + 1}`}
                >
                  {u && isImageLike(f) ? (
                    <img className={THUMB_MEDIA} src={u} alt="" draggable={false} />
                  ) : u && isVideoLike(f) ? (
                    <video className={THUMB_MEDIA} src={u} muted playsInline preload="metadata" />
                  ) : (
                    <span className="text-[11px] uppercase text-white/60">{(f.name.split(".").pop() || "").slice(0, 4)}</span>
                  )}
                  {isSpoilerFile(f) && (
                    <span
                      className="pointer-events-none absolute bottom-[3px] end-[3px] flex h-[18px] w-[18px] items-center justify-center rounded-full bg-black/65"
                      aria-label="پوشیده"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d={EYE_OFF} />
                      </svg>
                    </span>
                  )}
                </button>
              );
            })}
            {files.length < maxFiles && (
              <button
                type="button"
                className="h-[52px] w-[52px] shrink-0 cursor-pointer rounded-lg border-[1.5px] border-dashed border-white/40 bg-transparent p-0 text-[26px]"
                onClick={onAddMore}
                aria-label="افزودن"
              >
                +
              </button>
            )}
          </div>

          <form
            className={classNames("flex shrink-0 items-center gap-2 bg-slate-900/90 px-2.5 pb-2.5 pt-2", DESK, "min-[900px]:mb-3")}
            onSubmit={(e) => {
              e.preventDefault();
              if (!sending) onSend();
            }}
          >
            <input
              className="h-[42px] min-w-0 flex-1 select-text rounded-[21px] border-0 bg-white/[.12] px-4 text-start text-[15px] text-white outline-none [-webkit-user-select:text] placeholder:text-white/60"
              dir="rtl"
              value={caption}
              onChange={(e) => onCaptionChange(e.target.value)}
              placeholder="افزودن توضیح…"
            />
            <button type="submit" className="order-first flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-primary text-white disabled:opacity-50" disabled={sending} aria-label="ارسال">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <path d="M2.5 12 21 3l-4.5 18-5-6.5z" transform="scale(-1 1) translate(-24 0)" />
              </svg>
            </button>
          </form>
        </>
      )}
    </div>
  );

  return createPortal(body, document.body);
}
