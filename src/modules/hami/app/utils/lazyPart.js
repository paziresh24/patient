import dynamic from "next/dynamic";

/**
 * A part of the messenger that is only shown on demand (gallery, video player, media editor, forward sheet,
 * search results): out of the chat's first download, and fetched while the page is idle so that opening it
 * the first time is still instant.
 */
export function lazyPart(load) {
  const Part = dynamic(load, { ssr: false, loading: () => null });
  if (typeof window !== "undefined") {
    const warm = () => {
      load().catch(() => {});
    };
    const idle = window.requestIdleCallback || ((fn) => window.setTimeout(fn, 1));
    window.setTimeout(() => idle(warm, { timeout: 4000 }), 2500);
  }
  return Part;
}
