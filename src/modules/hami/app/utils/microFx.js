/**
 * Small touches of life for the whole messenger, with no change to any component:
 *  - a touch ripple (Telegram / Material) that spreads from the finger on every button, row and tab
 *  - images fade and settle in when they finish loading, instead of popping in
 * The ripple lives in its own fixed layer above the page (nothing in the layout moves) and is clipped to the button's shape.
 */
const TARGET = "button, [role=button], [role=menuitem], [role=tab], [data-chat-row], a[href]";
const NO_RIPPLE = ".message-item__bubble, [data-no-ripple], textarea, input, [contenteditable], .message-list [role=button]:not(.message-item__bubble *)";

function isDark(el) {
  let e = el;
  for (let i = 0; e && i < 4; i++, e = e.parentElement) {
    const m = getComputedStyle(e).backgroundColor.match(/rgba?\(([^)]+)\)/);
    if (!m) continue;
    const [r, g, b, a = "1"] = m[1].split(",").map((x) => parseFloat(x));
    if (a === 0) continue;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.55;
  }
  return false;
}

export function startMicroFx(root) {
  if (!root || typeof window === "undefined") return () => {};
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return () => {};
  const startedAt = performance.now();
  let layer = null;
  const getLayer = () => {
    if (layer && layer.isConnected) return layer;
    layer = document.createElement("div");
    layer.setAttribute("data-no-enter", "");
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483000;contain:layout paint;";
    document.body.appendChild(layer);
    return layer;
  };

  let active = null;
  const end = () => {
    if (!active) return;
    const { box, a } = active;
    active = null;
    box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: "ease-out", fill: "forwards" }).onfinish = () => box.remove();
    a?.finish?.();
  };
  const onDown = (e) => {
    if (e.button > 0 || (e.pointerType === "mouse" && e.button !== 0)) return;
    const el = e.target.closest?.(TARGET);
    if (!el || !root.contains(el) || el.matches(NO_RIPPLE) || el.closest("[data-no-ripple]") || el.disabled) return;
    const r = el.getBoundingClientRect();
    if (r.width < 24 || r.height < 24 || (r.width > 460 && r.height > 160)) return;
    end();
    const cs = getComputedStyle(el);
    const box = document.createElement("div");
    box.style.cssText = `position:absolute;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;overflow:hidden;border-radius:${cs.borderRadius};`;
    const size = Math.hypot(Math.max(e.clientX - r.left, r.right - e.clientX), Math.max(e.clientY - r.top, r.bottom - e.clientY)) * 2;
    const dot = document.createElement("span");
    dot.style.cssText = `position:absolute;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;background:${isDark(el) ? "rgba(255,255,255,0.28)" : "rgba(0,0,0,0.1)"};`;
    box.appendChild(dot);
    getLayer().appendChild(box);
    const a = dot.animate([{ transform: "scale(0.05)", opacity: 0.9 }, { transform: "scale(1)", opacity: 1 }], { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" });
    active = { box, a };
  };
  const onMove = (e) => {
    if (active && e.pointerType !== "mouse" && Math.abs(e.movementX) + Math.abs(e.movementY) > 6) end();
  };
  document.addEventListener("pointerdown", onDown, true);
  document.addEventListener("pointerup", end, true);
  document.addEventListener("pointercancel", end, true);
  document.addEventListener("pointermove", onMove, true);

  // images: a soft fade and settle when a picture finishes loading after the page is up
  const onLoad = (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.animate || performance.now() - startedAt < 800) return;
    if (img.closest("[data-no-enter]") || img.classList.contains("apple-emoji")) return;
    const r = img.getBoundingClientRect();
    if (r.width < 24) return;
    img.animate([{ opacity: 0, scale: "1.06" }, { opacity: 1, scale: "1" }], { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  };
  root.addEventListener("load", onLoad, true);

  return () => {
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("pointerup", end, true);
    document.removeEventListener("pointercancel", end, true);
    document.removeEventListener("pointermove", onMove, true);
    root.removeEventListener("load", onLoad, true);
    layer?.remove();
  };
}
