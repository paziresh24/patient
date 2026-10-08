/** The live Marham site. This page only shows it; it does not move the app. */
export const MARHAM_ORIGIN = 'https://marham.paziresh24.com';

/**
 * Turn /marham/... into an address on the existing Marham site.
 * The result always stays on MARHAM_ORIGIN.
 */
export function buildMarhamEmbedSrc(
  pathParam: string | string[] | undefined,
  query: Record<string, string | string[] | undefined>,
): string {
  const segments = Array.isArray(pathParam) ? pathParam : pathParam ? [pathParam] : [];
  const safePath = segments
    .filter((segment) => segment.length > 0 && segment !== '.' && segment !== '..')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  const url = new URL(safePath ? `/${safePath}` : '/', MARHAM_ORIGIN);
  if (url.origin !== MARHAM_ORIGIN) return `${MARHAM_ORIGIN}/?embed=1`;

  for (const [key, value] of Object.entries(query)) {
    if (key === 'path' || key === 'embed' || value == null) continue;
    if (Array.isArray(value)) {
      for (const item of value) url.searchParams.append(key, item);
    } else {
      url.searchParams.append(key, value);
    }
  }

  url.searchParams.set('embed', '1');
  return url.toString();
}

/** Outer address for a page Marham reports from inside the frame. */
export function marhamShellHrefFromEmbed(path: string, search: string): string | null {
  const bare = path.split('?')[0]?.split('#')[0] ?? '';
  if (!bare.startsWith('/') || bare.startsWith('//') || bare.includes('\\') || bare.includes('..')) {
    return null;
  }
  const withSlash = bare.endsWith('/') ? bare : `${bare}/`;
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  params.delete('embed');
  params.delete('path');
  const query = params.toString();
  return `/marham${withSlash}${query ? `?${query}` : ''}`;
}
