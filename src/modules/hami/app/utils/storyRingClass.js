/** CSS classes for Instagram-style story ring (gradient unseen / gray seen). */
export function storyRingWrapClass(ring, baseClass = "") {
  if (!ring) return baseClass.trim() || undefined;
  const mod = ring === "seen" ? "hami-story-ring--seen" : "hami-story-ring--unseen";
  return [baseClass, "hami-story-ring", mod].filter(Boolean).join(" ");
}
