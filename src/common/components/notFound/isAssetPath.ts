/**
 * A 404 nobody reads as a page: a stale build's chunk or data file, an API call, a static file, a bot probe.
 * `_error` answers these with Next's own tiny page (as before) instead of rendering the site's header and footer.
 */
export const isAssetPath = (url: string | undefined | null): boolean => {
  if (!url) return false;
  const path = url.split(/[?#]/)[0];
  if (/^\/(_next|api)\//.test(path)) return true;
  const ext = /\.([a-z0-9]{1,5})$/i.exec(path)?.[1]?.toLowerCase();
  return !!ext && ext !== 'html' && ext !== 'htm';
};
