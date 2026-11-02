import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  loadImageCanvas,
  rotateCanvas,
  cropCanvas,
  pixelatedCopy,
  applyAdjust,
  computeAutoLevels,
  scaledCopy,
  canvasToFile,
  makeCanvas,
} from "./imageOps";
import classNames from "@/common/utils/classNames";
import RefreshIcon from "@/common/components/icons/refresh";

const TAP = "[-webkit-tap-highlight-color:transparent]";
const TEXT_BTN = `h-10 cursor-pointer rounded-full border-0 bg-transparent px-3 text-[15px] font-medium text-slate-700 active:bg-black/[0.06] disabled:opacity-40 ${TAP}`;
const PILL = `inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border-0 bg-slate-100 px-3.5 py-1.5 text-[13px] font-semibold text-slate-700 disabled:opacity-40 ${TAP}`;
const ROW = "flex flex-wrap justify-center gap-2";
const EMPTY = "text-center text-sm text-slate-500";
// گوشه‌های کادر برش در دستگاه مختصات تصویر هستند، پس عمداً چپ/راست فیزیکی
const HANDLE_BASE =
  "absolute h-7 w-7 touch-none after:absolute after:h-[18px] after:w-[18px] after:border-white after:content-['']";
const HANDLE = {
  tl: "-left-2 -top-2 cursor-nwse-resize after:left-1.5 after:top-1.5 after:border-l-4 after:border-t-4",
  tr: "-right-2 -top-2 cursor-nesw-resize after:right-1.5 after:top-1.5 after:border-r-4 after:border-t-4",
  bl: "-bottom-2 -left-2 cursor-nesw-resize after:bottom-1.5 after:left-1.5 after:border-b-4 after:border-l-4",
  br: "-bottom-2 -right-2 cursor-nwse-resize after:bottom-1.5 after:right-1.5 after:border-b-4 after:border-r-4",
};

const COLORS = ["#ffffff", "#111111", "#ef4444", "#facc15", "#3b82f6"];
const RATIOS = [
  { id: "free", label: "آزاد", value: null },
  { id: "square", label: "مربع", value: 1 },
  { id: "43", label: "۴:۳", value: 4 / 3 },
];
const TITLES = { crop: "برش", draw: "کشیدن", blur: "محو", adjust: "نور" };

function fullRect(c) {
  return { x: 0, y: 0, w: c.width, h: c.height };
}

function ratioRect(c, ratio) {
  if (!ratio) return fullRect(c);
  let w = c.width;
  let h = w / ratio;
  if (h > c.height) {
    h = c.height;
    w = h * ratio;
  }
  return { x: (c.width - w) / 2, y: (c.height - h) / 2, w, h };
}

// تغییر اندازه‌ی کادر برش از یک گوشه، با حفظ نسبت در صورت نیاز
function resizeRect(r0, handle, dx, dy, ratio, W, H) {
  const min = Math.max(24, Math.min(W, H) * 0.05);
  let x1 = r0.x;
  let y1 = r0.y;
  let x2 = r0.x + r0.w;
  let y2 = r0.y + r0.h;
  const left = handle.includes("l");
  const top = handle.includes("t");
  if (left) x1 = Math.min(Math.max(0, x1 + dx), x2 - min);
  else x2 = Math.max(Math.min(W, x2 + dx), x1 + min);
  if (top) y1 = Math.min(Math.max(0, y1 + dy), y2 - min);
  else y2 = Math.max(Math.min(H, y2 + dy), y1 + min);
  if (ratio) {
    let w = x2 - x1;
    let h = w / ratio;
    const maxH = top ? y2 : H - y1;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    if (left) x1 = x2 - w;
    else x2 = x1 + w;
    if (top) y1 = y2 - h;
    else y2 = y1 + h;
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

function drawArrow(ctx, a, b, lw) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const head = lw * 4;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - head * Math.cos(ang - 0.45), b.y - head * Math.sin(ang - 0.45));
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - head * Math.cos(ang + 0.45), b.y - head * Math.sin(ang + 0.45));
  ctx.stroke();
}

function strokePath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) ctx.lineTo(pts[0].x + 0.1, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

// کشیدن همه‌ی عملیات قلم، فلش و متن روی ctx
function paintDrawOps(ctx, ops) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const op of ops) {
    ctx.strokeStyle = op.color;
    ctx.fillStyle = op.color;
    ctx.lineWidth = op.lw;
    if (op.type === "pen") strokePath(ctx, op.pts);
    else if (op.type === "arrow" && op.pts.length > 1) drawArrow(ctx, op.pts[0], op.pts[op.pts.length - 1], op.lw);
    else if (op.type === "text") {
      ctx.font = `bold ${op.size}px Vazirmatn, Tahoma, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = "rtl";
      ctx.lineWidth = op.size / 7;
      ctx.strokeStyle = op.color === "#111111" ? "#ffffff" : "rgba(0,0,0,0.75)";
      ctx.strokeText(op.text, op.x, op.y);
      ctx.fillText(op.text, op.x, op.y);
    }
  }
}

// محو: نسخه‌ی شطرنجی فقط داخل ناحیه‌های انتخاب‌شده کشیده می‌شود
function paintBlurOps(ctx, ops, pix) {
  const brushes = ops.filter((o) => o.type === "brush");
  for (const op of ops) {
    if (op.type !== "rect") continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(op.x, op.y, op.w, op.h);
    ctx.clip();
    ctx.drawImage(pix, 0, 0);
    ctx.restore();
  }
  if (!brushes.length) return;
  // همه‌ی مسیرهای قلم محو در یک ماسک
  const mask = makeCanvas(pix.width, pix.height);
  const m = mask.getContext("2d");
  m.lineCap = "round";
  m.lineJoin = "round";
  m.strokeStyle = "#000";
  for (const op of brushes) {
    m.lineWidth = op.size;
    strokePath(m, op.pts);
  }
  m.globalCompositeOperation = "source-in";
  m.drawImage(pix, 0, 0);
  ctx.drawImage(mask, 0, 0);
}

function normRect(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

export default function ToolSession({ file, tool, onDone, onCancel }) {
  const [base, setBase] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const [box, setBox] = useState(null);

  // اندازه‌ی نمایش بوم از فضای واقعی صحنه
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setBox({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // برش
  const [rect, setRect] = useState(null);
  const [ratio, setRatio] = useState("free");
  // کشیدن و محو
  const [ops, setOps] = useState([]);
  const [color, setColor] = useState(COLORS[2]);
  const [mode, setMode] = useState(tool === "blur" ? "brush" : "pen");
  const [textAt, setTextAt] = useState(null);
  const [textValue, setTextValue] = useState("");
  const liveRef = useRef(null);
  const [liveTick, setLiveTick] = useState(0);
  // نور
  const [adj, setAdj] = useState({ brightness: 0, contrast: 0, sharpness: 0, levels: null });

  useEffect(() => {
    let cancelled = false;
    loadImageCanvas(file)
      .then((c) => {
        if (cancelled) return;
        setBase(c);
        setRect(fullRect(c));
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [file]);

  const longEdge = base ? Math.max(base.width, base.height) : 1000;
  const pix = useMemo(
    () => (base && tool === "blur" ? pixelatedCopy(base, Math.max(10, Math.round(longEdge / 40))) : null),
    [base, tool, longEdge]
  );
  const preview = useMemo(() => (base && tool === "adjust" ? scaledCopy(base, 1280) : null), [base, tool]);

  // بازکشیدن نمایش
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !base) return undefined;
    const raf = requestAnimationFrame(() => {
      if (tool === "adjust") {
        const out = applyAdjust(preview, adj);
        cv.width = out.width;
        cv.height = out.height;
        cv.getContext("2d").drawImage(out, 0, 0);
        return;
      }
      if (cv.width !== base.width || cv.height !== base.height) {
        cv.width = base.width;
        cv.height = base.height;
      }
      const ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(base, 0, 0);
      const live = liveRef.current ? [liveRef.current] : [];
      if (tool === "draw") paintDrawOps(ctx, [...ops, ...live]);
      if (tool === "blur") {
        paintBlurOps(ctx, ops.concat(live.filter((o) => o.type !== "rect")), pix);
        const lr = live.find((o) => o.type === "rect");
        if (lr) {
          ctx.save();
          ctx.setLineDash([longEdge / 80, longEdge / 120]);
          ctx.lineWidth = Math.max(2, longEdge / 400);
          ctx.strokeStyle = "#fff";
          ctx.strokeRect(lr.x, lr.y, lr.w, lr.h);
          ctx.restore();
        }
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [base, tool, ops, liveTick, pix, preview, adj, longEdge]);

  const toImg = useCallback((e) => {
    const cv = canvasRef.current;
    const r = cv.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * cv.width) / r.width,
      y: ((e.clientY - r.top) * cv.height) / r.height,
    };
  }, []);

  const onCanvasDown = (e) => {
    if (!base || (tool !== "draw" && tool !== "blur")) return;
    e.preventDefault();
    const p = toImg(e);
    if (tool === "draw" && mode === "text") {
      setTextAt(p);
      setTextValue("");
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (tool === "draw") {
      liveRef.current = { type: mode, color, lw: Math.max(3, longEdge / 160), pts: [p] };
    } else if (mode === "rect") {
      liveRef.current = { type: "rect", start: p, x: p.x, y: p.y, w: 0, h: 0 };
    } else {
      liveRef.current = { type: "brush", size: Math.max(16, longEdge / 14), pts: [p] };
    }
    setLiveTick((t) => t + 1);
  };
  const onCanvasMove = (e) => {
    const live = liveRef.current;
    if (!live) return;
    const p = toImg(e);
    if (live.type === "rect") Object.assign(live, normRect(live.start, p));
    else if (live.type === "arrow") live.pts = [live.pts[0], p];
    else live.pts.push(p);
    setLiveTick((t) => t + 1);
  };
  const onCanvasUp = () => {
    const live = liveRef.current;
    liveRef.current = null;
    if (!live) return;
    if (live.type === "rect" && (live.w < 4 || live.h < 4)) {
      setLiveTick((t) => t + 1);
      return;
    }
    if (live.type === "rect") delete live.start;
    setOps((o) => [...o, live]);
  };

  const commitText = (value) => {
    if (!textAt) return;
    const t = (value || "").trim();
    if (t && textAt) {
      setOps((o) => [...o, { type: "text", text: t, x: textAt.x, y: textAt.y, color, size: Math.max(18, longEdge / 16) }]);
    }
    setTextAt(null);
    setTextValue("");
  };

  // کادر برش
  const dragRef = useRef(null);
  const onCropDown = (handle) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    const cv = canvasRef.current;
    const r = cv.getBoundingClientRect();
    dragRef.current = { handle, sx: e.clientX, sy: e.clientY, r0: rect, scale: cv.width / r.width };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onCropMove = (e) => {
    const d = dragRef.current;
    if (!d || !base) return;
    const dx = (e.clientX - d.sx) * d.scale;
    const dy = (e.clientY - d.sy) * d.scale;
    if (d.handle === "move") {
      setRect({
        ...d.r0,
        x: Math.min(Math.max(0, d.r0.x + dx), base.width - d.r0.w),
        y: Math.min(Math.max(0, d.r0.y + dy), base.height - d.r0.h),
      });
    } else {
      const rv = RATIOS.find((x) => x.id === ratio)?.value || null;
      setRect(resizeRect(d.r0, d.handle, dx, dy, rv, base.width, base.height));
    }
  };
  const onCropUp = () => {
    dragRef.current = null;
  };
  const pickRatio = (id) => {
    setRatio(id);
    if (base) setRect(ratioRect(base, RATIOS.find((x) => x.id === id)?.value));
  };
  const rotate = () => {
    if (!base) return;
    const c = rotateCanvas(base, -1);
    setBase(c);
    setRect(ratioRect(c, RATIOS.find((x) => x.id === ratio)?.value));
  };

  const apply = async () => {
    if (!base || busy) return;
    setBusy(true);
    try {
      let out;
      if (tool === "crop") out = cropCanvas(base, rect);
      else if (tool === "adjust") out = applyAdjust(base, adj);
      else {
        out = makeCanvas(base.width, base.height);
        const ctx = out.getContext("2d");
        ctx.drawImage(base, 0, 0);
        if (tool === "draw") paintDrawOps(ctx, ops);
        else paintBlurOps(ctx, ops, pix);
      }
      onDone(await canvasToFile(out, file));
    } catch {
      setBusy(false);
      setError(true);
    }
  };

  // نسبت تصویر برای نمایش (در حالت نور، پیش‌نمایش کوچک‌تر است ولی نسبت یکی است)
  const displaySize = (() => {
    if (!base || !box) return undefined;
    const s = Math.min(box.w / base.width, box.h / base.height);
    return { width: `${Math.floor(base.width * s)}px`, height: `${Math.floor(base.height * s)}px` };
  })();

  const pct = (v, total) => `${(v / total) * 100}%`;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-2">
        <button type="button" className={TEXT_BTN} onClick={onCancel}>
          انصراف
        </button>
        <span className="text-base font-medium">{TITLES[tool]}</span>
        <button type="button" className={classNames(TEXT_BTN, "font-bold text-primary")} onClick={apply} disabled={!base || busy}>
          {busy ? "…" : "تأیید"}
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden bg-slate-100 p-3" ref={stageRef}>
        {error ? (
          <div className={EMPTY}>این تصویر قابل ویرایش نیست.</div>
        ) : !base ? (
          <div className={EMPTY}>در حال بارگذاری…</div>
        ) : (
          <div className="relative inline-flex max-h-full max-w-full">
            <canvas
              ref={canvasRef}
              className={classNames("block max-h-full max-w-full touch-none", (tool === "draw" || tool === "blur") && "cursor-crosshair")}
              style={displaySize}
              onPointerDown={onCanvasDown}
              onPointerMove={onCanvasMove}
              onPointerUp={onCanvasUp}
              onPointerCancel={onCanvasUp}
            />
            {tool === "crop" && rect && (
              <div className="absolute inset-0 touch-none" onPointerMove={onCropMove} onPointerUp={onCropUp} onPointerCancel={onCropUp}>
                <div
                  className="absolute cursor-move touch-none border-[1.5px] border-white shadow-[0_0_0_9999px_rgba(0,0,0,.55)]"
                  style={{
                    left: pct(rect.x, base.width),
                    top: pct(rect.y, base.height),
                    width: pct(rect.w, base.width),
                    height: pct(rect.h, base.height),
                  }}
                  onPointerDown={onCropDown("move")}
                >
                  <span className="pointer-events-none absolute inset-0">
                    <i className="absolute inset-y-0 left-[33.3%] w-px bg-white/35" />
                    <i className="absolute inset-y-0 left-[66.6%] w-px bg-white/35" />
                    <i className="absolute inset-x-0 top-[33.3%] h-px bg-white/35" />
                    <i className="absolute inset-x-0 top-[66.6%] h-px bg-white/35" />
                  </span>
                  {["tl", "tr", "bl", "br"].map((h) => (
                    <span key={h} className={classNames(HANDLE_BASE, HANDLE[h])} onPointerDown={onCropDown(h)} />
                  ))}
                </div>
              </div>
            )}
            {textAt && (
              <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: pct(textAt.x, base.width), top: pct(textAt.y, base.height) }}>
                <input
                  className="min-w-[120px] select-text rounded-lg border border-white/50 bg-black/55 px-2.5 py-1.5 text-base font-bold outline-none [-webkit-user-select:text]"
                  autoFocus
                  dir="auto"
                  value={textValue}
                  placeholder="متن"
                  style={{ color }}
                  onChange={(e) => setTextValue(e.target.value)}
                  onKeyDown={(e) => {
                    // ثبت فقط از blur تا متن دوبار اضافه نشود
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") {
                      e.currentTarget.value = "";
                      e.currentTarget.blur();
                    }
                  }}
                  onBlur={(e) => commitText(e.currentTarget.value)}
                />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-2.5 border-t border-slate-100 bg-white px-3 pb-3.5 pt-2.5 [@media(min-width:900px)]:mx-auto [@media(min-width:900px)]:w-full [@media(min-width:900px)]:max-w-[640px]">
        {tool === "crop" && (
          <div className={ROW}>
            {RATIOS.map((r) => (
              <button
                key={r.id}
                type="button"
                className={classNames(PILL, ratio === r.id && "bg-primary text-white")}
                onClick={() => pickRatio(r.id)}
              >
                {r.label}
              </button>
            ))}
            <button type="button" className={PILL} onClick={rotate} aria-label="چرخش">
              <RefreshIcon className="h-4 w-4" aria-hidden />
              چرخش
            </button>
          </div>
        )}

        {tool === "draw" && (
          <>
            <div className={ROW}>
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={classNames("h-[30px] w-[30px] cursor-pointer rounded-full border-2 border-slate-300 p-0", color === c && "border-white ring-2 ring-primary")}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                  aria-label="رنگ"
                />
              ))}
            </div>
            <div className={ROW}>
              {[
                ["pen", "قلم"],
                ["arrow", "فلش"],
                ["text", "متن"],
              ].map(([id, label]) => (
                <button key={id} type="button" className={classNames(PILL, mode === id && "bg-primary text-white")} onClick={() => setMode(id)}>
                  {label}
                </button>
              ))}
              <button type="button" className={PILL} disabled={!ops.length} onClick={() => setOps((o) => o.slice(0, -1))}>
                برگرداندن
              </button>
            </div>
          </>
        )}

        {tool === "blur" && (
          <div className={ROW}>
            {[
              ["brush", "قلم"],
              ["rect", "کادر"],
            ].map(([id, label]) => (
              <button key={id} type="button" className={classNames(PILL, mode === id && "bg-primary text-white")} onClick={() => setMode(id)}>
                {label}
              </button>
            ))}
            <button type="button" className={PILL} disabled={!ops.length} onClick={() => setOps((o) => o.slice(0, -1))}>
              برگرداندن
            </button>
          </div>
        )}

        {tool === "adjust" && (
          <>
            {[
              ["brightness", "روشنایی", -100, 100],
              ["contrast", "کنتراست", -100, 100],
              ["sharpness", "وضوح", 0, 100],
            ].map(([key, label, min, max]) => (
              <label key={key} className="flex items-center gap-3 text-[13px]">
                <span className="w-16 shrink-0">{label}</span>
                <input
                  className="flex-1 accent-primary"
                  type="range"
                  min={min}
                  max={max}
                  value={adj[key]}
                  onChange={(e) => setAdj((a) => ({ ...a, [key]: Number(e.target.value) }))}
                />
              </label>
            ))}
            <div className={ROW}>
              <button
                type="button"
                className={classNames(PILL, adj.levels && "bg-primary text-white")}
                onClick={() =>
                  setAdj((a) => (a.levels ? { ...a, levels: null } : { ...a, levels: computeAutoLevels(base) }))
                }
                disabled={!base}
              >
                خودکار
              </button>
              <button
                type="button"
                className={PILL}
                onClick={() => setAdj({ brightness: 0, contrast: 0, sharpness: 0, levels: null })}
              >
                بازنشانی
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
