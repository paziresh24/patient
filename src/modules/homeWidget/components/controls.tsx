/** The home-screen look behind a preview (a wallpaper, not a flat card). */
export const WALLPAPER = 'bg-gradient-to-br from-[#d9c7a3] via-[#c2a35f] to-[#4a5a92]';

/** id / size / sample travel between the catalog and a widget's page. */
export const carry = (query: Record<string, string | undefined>) => {
  const q = new URLSearchParams();
  for (const k of ['id', 'size', 'sample']) if (query[k]) q.set(k, query[k] as string);
  const s = q.toString();
  return s ? `?${s}` : '';
};
