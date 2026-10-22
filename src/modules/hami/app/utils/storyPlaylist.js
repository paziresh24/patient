/**
 * Fixed story queue in URL: ?queue=2627,2636,2634
 * Current story = route :id; index in queue; prev/next within queue; exit after last.
 * Legacy: ?next=2636,2634 with /stories/2627 still resolves to [2627,2636,2634].
 */

export function parseStoryIdList(raw) {
  if (raw == null || String(raw).trim() === "") return [];
  const seen = new Set();
  const ids = [];
  for (const part of String(raw).split(",")) {
    const id = part.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

/** @deprecated alias */
export const parseNextStoryIds = parseStoryIdList;

/**
 * @param {string|number|undefined} currentId
 * @param {URLSearchParams|{ get: (k: string) => string | null }} searchParams
 * @returns {string[]|null}
 */
export function resolveStoryPlaylist(currentId, searchParams) {
  if (currentId == null || currentId === "") return null;

  const queueRaw = searchParams?.get("queue");
  if (queueRaw != null && String(queueRaw).trim() !== "") {
    const ids = parseStoryIdList(queueRaw);
    return ids.length > 1 ? ids : null;
  }

  const nextRaw = searchParams?.get("next");
  const nextIds = parseStoryIdList(nextRaw);
  if (nextIds.length === 0) return null;

  const cur = String(currentId);
  const playlist = [cur];
  for (const nid of nextIds) {
    if (!playlist.includes(nid)) playlist.push(nid);
  }
  return playlist.length > 1 ? playlist : null;
}

/** Nav query keeps the full queue so the user can go back to earlier stories. */
export function buildStoryViewerNavQuery({ onlyThisAuthor = false, storyPlaylist = null } = {}) {
  const parts = [];
  if (onlyThisAuthor) parts.push("only=1");
  if (storyPlaylist && storyPlaylist.length > 1) {
    parts.push(`queue=${storyPlaylist.join(",")}`);
  }
  return parts.length ? `?${parts.join("&")}` : "";
}

/** @param {{ onlyThisAuthor?: boolean, playlistIds?: Array<string|number> }} opts */
export function buildStoryOpenQuery({ onlyThisAuthor = false, playlistIds = [] } = {}) {
  const ids = parseStoryIdList(playlistIds.join(","));
  if (ids.length <= 1) {
    return onlyThisAuthor ? "?only=1" : "";
  }
  const parts = [];
  if (onlyThisAuthor) parts.push("only=1");
  parts.push(`queue=${ids.join(",")}`);
  return `?${parts.join("&")}`;
}
