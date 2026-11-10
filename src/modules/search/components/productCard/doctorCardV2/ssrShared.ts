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
