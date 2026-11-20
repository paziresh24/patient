/** Behind a preview: a quiet home-screen grey, so the widget is seen as it sits on the phone, not on a painting. */
export const WALLPAPER = 'bg-[#E9EBF0]';

/** id / size / sample travel between the catalog and a widget's page. */
export const carry = (query: Record<string, string | undefined>) => {
  const q = new URLSearchParams();
  for (const k of ['id', 'size', 'sample']) if (query[k]) q.set(k, query[k] as string);
  const s = q.toString();
  return s ? `?${s}` : '';
};
