/** Slug as one key, plain or percent-encoded (search data is plain, a profile link may be encoded). */
export const plainSlug = (slug: string) => {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
};

/** The card's lookup in the server's «تلفنی» answers (doctorCardV2/ssr.ts); undefined = not read by the server. */
export const phoneCallOf = (map: Record<string, boolean> | undefined, slug: string | undefined) =>
  map && slug && Object.prototype.hasOwnProperty.call(map, plainSlug(slug)) ? map[plainSlug(slug)] : undefined;

/** The card's lookup in the server's presence answers, in the shape `useDoctorPresence` gives; undefined = not read. */
export const presenceOf = <P>(map: Record<string, P | null> | undefined, slug: string | undefined) =>
  map && slug && Object.prototype.hasOwnProperty.call(map, plainSlug(slug))
    ? { presence: map[plainSlug(slug)] ?? null, resolved: true }
    : undefined;

/** Share of doctors whose new card shows «اولین نوبت: …» instead of «آخرین بازدید» (Mohammad 2026-11-16: 25%, then «برسه به کل کسانی که توی رول اوت کنونی کارد های جدیدم هستن» = all; 2026-11-19 50/50 by doctor to measure the text itself before the whole site: «اول امار هم بگیر به من نشون بده ببینیم تاثیر واقعا بهتر بوده یانبوده»). */
export const FIRST_TURN_PERCENT = 50;

/**
 * Whether this doctor's new card shows «اولین نوبت: …» (the search time) instead of Hami's «آخرین بازدید». Fixed per doctor
 * (salted hash of the plain slug): the same answer on the server and in the browser, for every visitor, on every page.
 */
export const firstTurnDoctor = (slug: string | null | undefined, percent = FIRST_TURN_PERCENT): boolean => {
  if (!slug) return false;
  const key = `first-turn:${plainSlug(slug)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) % 100 < percent;
};
