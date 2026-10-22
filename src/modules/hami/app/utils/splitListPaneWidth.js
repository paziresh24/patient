export const SPLIT_LIST_PANE_WIDTH_STORAGE_KEY = "hami_chats_list_pane_width";
export const MIN_LIST_WIDTH = 300;
const BASE_MIN_DETAIL_WIDTH = 400;

export function getMinDetailWidth(containerWidth) {
  if (containerWidth >= 2560) return 520;
  if (containerWidth >= 1920) return 460;
  return BASE_MIN_DETAIL_WIDTH;
}

export function getMaxListWidth(containerWidth) {
  const container = Math.max(containerWidth || 0, MIN_LIST_WIDTH + BASE_MIN_DETAIL_WIDTH);
  const minDetail = getMinDetailWidth(container);
  const maxByDetail = container - minDetail;
  const maxByRatio = Math.floor(container * 0.42);
  const absoluteCap =
    container >= 3200 ? 900 :
    container >= 2560 ? 780 :
    container >= 1920 ? 660 :
    container >= 1600 ? 600 :
    560;

  return Math.max(MIN_LIST_WIDTH, Math.min(absoluteCap, maxByDetail, maxByRatio));
}

export function getDefaultListWidth(containerWidth) {
  const w = containerWidth ?? (typeof window !== "undefined" ? window.innerWidth : 1081);
  if (w >= 2560) return 460;
  if (w >= 1920) return 420;
  if (w >= 1400) return 400;
  if (w >= 1281) return 380;
  if (w >= 1081) return 360;
  return 380;
}

export function readStoredListWidth() {
  try {
    const raw = localStorage.getItem(SPLIT_LIST_PANE_WIDTH_STORAGE_KEY);
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clampListWidth(width, containerWidth) {
  const max = getMaxListWidth(containerWidth);
  return Math.max(MIN_LIST_WIDTH, Math.min(max, width));
}

export function resolveSplitListPaneWidth(containerWidth) {
  const container =
    containerWidth ?? (typeof window !== "undefined" ? window.innerWidth : 1081);
  const stored = readStoredListWidth();
  const base = stored ?? getDefaultListWidth(container);
  return clampListWidth(base, container);
}

export function applySplitListPaneWidthCssVar(containerWidth) {
  if (typeof window === "undefined" || window.innerWidth < 1081) {
    return null;
  }
  const width = resolveSplitListPaneWidth(containerWidth);
  if (typeof document !== "undefined") {
    document.documentElement.style.setProperty("--chats-list-pane-width", `${width}px`);
  }
  return width;
}

export function persistSplitListPaneWidth(width) {
  try {
    localStorage.setItem(SPLIT_LIST_PANE_WIDTH_STORAGE_KEY, String(Math.round(width)));
  } catch {
    // ignore
  }
}
