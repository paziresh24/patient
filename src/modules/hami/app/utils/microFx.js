/**
 * Small touches of life for the whole messenger, with no change to any component:
 *  - images fade and settle in when they finish loading, instead of popping in
 * (the touch ripple on buttons was removed on purpose: the owner does not want it)
 */
export function startMicroFx(root) {
  if (!root || typeof window === "undefined") return () => {};
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return () => {};
  const startedAt = performance.now();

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
    root.removeEventListener("load", onLoad, true);
  };
}
