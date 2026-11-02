/**
 * A safety net for motion: any block that appears in the messenger (a banner, a header of a screen, a card, a panel…)
 * and has no entrance of its own slides and fades in, so no corner of the app pops in. Only `opacity` and the separate
 * `translate` property are animated, so a block that positions itself with `transform` is not disturbed.
 * Left alone: messages and chat rows (they have their own), things that are already animating (menus, sheets), fixed
 * overlays, a big re-render (a whole list swapped at once), and the first moments after load (skeleton → content).
 */
const SKIP = ".message-list, [data-message-id], [data-chat-row], [data-no-enter], .tg-pop, .tg-rise";
const SMALL = new Set(["SVG", "IMG", "VIDEO", "CANVAS", "INPUT", "TEXTAREA", "I", "B", "PATH", "USE"]);

export function startAutoEnter(root) {
  if (!root || typeof window === "undefined" || !root.animate) return () => {};
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return () => {};
  const startedAt = performance.now();
  const mo = new MutationObserver((records) => {
    if (performance.now() - startedAt < 1500) return;
    const added = [];
    for (const rec of records) for (const n of rec.addedNodes) if (n.nodeType === 1) added.push(n);
    if (!added.length || added.length > 10) return;
    requestAnimationFrame(() => {
      for (const n of added) {
        if (!n.isConnected || SMALL.has(n.tagName.toUpperCase()) || n.matches(SKIP) || n.closest(SKIP)) continue;
        const r = n.getBoundingClientRect();
        const cs = getComputedStyle(n);
        // remembered for the exit: once React removes it, it can no longer be measured
        n.__tgBox = { w: r.width, h: r.height, fixed: cs.position === "fixed" };
        if (n.getAnimations().length || n.parentElement?.getAnimations().length) continue;
        if (r.width < 40 || r.height < 20) continue;
        if (cs.position === "fixed" || cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0") continue;
        if (r.bottom < 0 || r.top > window.innerHeight) continue;
        n.animate([{ opacity: 0, translate: "0 10px" }, { opacity: 1, translate: "0 0" }], {
          duration: 260,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        });
      }
    });
  });
  mo.observe(root, { childList: true, subtree: true });

  // exits: a block that React removes (a banner closed, a bar taken off, chips replaced) is put back as an inert copy that
  // fades and folds away, then is deleted. Never for messages, rows, whole screens, fields, media or fixed overlays.
  const SKIP_EXIT = ".message-list, [data-message-id], [data-chat-row], [data-no-enter], [data-no-exit]";
  const NO_CLONE = "textarea, input, video, canvas, audio, iframe, [contenteditable]";
  const exitMo = new MutationObserver((records) => {
    if (performance.now() - startedAt < 1500) return;
    let budget = 3;
    for (const rec of records) {
      const parent = rec.target;
      if (!parent || !parent.isConnected || parent.closest?.(SKIP_EXIT)) continue;
      for (const n of rec.removedNodes) {
        if (budget <= 0) return;
        if (n.nodeType !== 1 || n.matches?.(SKIP_EXIT) || n.hasAttribute?.("data-tg-ghost")) continue;
        if (SMALL.has(n.tagName.toUpperCase()) || n.matches?.(NO_CLONE) || n.querySelector?.(NO_CLONE)) continue;
        const box = n.__tgBox;
        if (!box || box.w < 40 || box.h < 20 || box.h > window.innerHeight * 0.45 || box.fixed) continue;
        const ghost = n.cloneNode(true);
        ghost.setAttribute("data-tg-ghost", "");
        ghost.setAttribute("aria-hidden", "true");
        ghost.removeAttribute("id");
        ghost.style.pointerEvents = "none";
        const ref = rec.nextSibling && rec.nextSibling.parentNode === parent ? rec.nextSibling : null;
        try {
          parent.insertBefore(ghost, ref);
        } catch {
          continue;
        }
        budget--;
        const a = ghost.animate(
          [
            { opacity: 1, translate: "0 0", maxHeight: `${box.h}px` },
            { opacity: 0, translate: "0 -8px", maxHeight: "0px", marginTop: "0px", marginBottom: "0px", paddingTop: "0px", paddingBottom: "0px" },
          ],
          { duration: 230, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" }
        );
        ghost.style.overflow = "hidden";
        a.onfinish = a.oncancel = () => ghost.remove();
      }
    }
  });
  // what a block measured while it was still on screen (a removed node can no longer be measured)
  const measure = () => {
    root.querySelectorAll("section, [role=region], [role=status], [role=alert], [role=complementary], [role=toolbar], [class*=banner], [class*=-bar], [class*=chip], .tg-rise, .tg-chip, .tg-bar-in-up, .tg-bar-in-down").forEach((el) => {
      if (el.closest(SKIP_EXIT)) return;
      const r = el.getBoundingClientRect();
      el.__tgBox = { w: r.width, h: r.height, fixed: getComputedStyle(el).position === "fixed" };
    });
  };
  let measureTimer = 0;
  const scheduleMeasure = () => {
    if (measureTimer) return;
    measureTimer = window.setTimeout(() => {
      measureTimer = 0;
      measure();
    }, 400);
  };
  const measureMo = new MutationObserver(scheduleMeasure);
  measureMo.observe(root, { childList: true, subtree: true });
  exitMo.observe(root, { childList: true, subtree: true });
  scheduleMeasure();
  return () => {
    mo.disconnect();
    exitMo.disconnect();
    measureMo.disconnect();
    window.clearTimeout(measureTimer);
  };
}
