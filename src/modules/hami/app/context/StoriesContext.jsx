import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  fetchStories,
  fetchStoryPostCapability,
  buildStoryAvatarStatesFromStories,
  invalidateStoriesListCache,
  peekStoriesListSync,
} from "../api/stories";
import { CACHE_KEYS, TTL, getCacheSync } from "../utils/appDataCache";
import { deferNonCriticalWork } from "../utils/deferNonCriticalWork";
import { TICKETS_LIST_READY_EVENT } from "../utils/bootEvents";
import { STORIES_ENABLED } from "../constants/features";

const StoriesContext = createContext(null);

const FALLBACK_LOAD_MS = 2000;

function readInitialStoriesState() {
  const storiesHit = peekStoriesListSync({ allowStale: true });
  const list = Array.isArray(storiesHit.payload?.data) ? storiesHit.payload.data : [];
  const canPostHit = getCacheSync(CACHE_KEYS.storiesCanPost, {
    ttlMs: TTL.storiesCanPost,
    allowStale: true,
  });
  const hasStoriesCache = !!storiesHit.payload;
  return {
    stories: list,
    canPost: canPostHit?.data?.canPost === true,
    canCreate:
      typeof canPostHit?.data?.canCreate === "boolean"
        ? canPostHit.data.canCreate
        : canPostHit?.data?.blocked === true
          ? false
          : false,
    storyPostBlocked: canPostHit?.data?.blocked === true,
    storyPostBlock: canPostHit?.data?.block || null,
    loading: !hasStoriesCache,
    loaded: hasStoriesCache,
  };
}

const emptyStoriesValue = {
  stories: [],
  storyAvatarStates: {},
  canPost: false,
  canCreate: false,
  storyPostBlocked: false,
  storyPostBlock: null,
  loading: true,
  loaded: false,
  refreshStories: async () => [],
};

export function useStories() {
  const ctx = useContext(StoriesContext);
  return ctx ?? emptyStoriesValue;
}

export function StoriesProvider({ children }) {
  const initialRef = useRef(null);
  if (!initialRef.current) {
    initialRef.current = readInitialStoriesState();
  }
  const initial = initialRef.current;

  const [stories, setStories] = useState(initial.stories);
  const [canPost, setCanPost] = useState(initial.canPost);
  const [canCreate, setCanCreate] = useState(initial.canCreate);
  const [storyPostBlocked, setStoryPostBlocked] = useState(initial.storyPostBlocked);
  const [storyPostBlock, setStoryPostBlock] = useState(initial.storyPostBlock);
  const [loading, setLoading] = useState(initial.loading);
  const [loaded, setLoaded] = useState(initial.loaded);
  const loadPromiseRef = useRef(null);
  const scheduledRef = useRef(false);

  const applyCapability = useCallback((cap) => {
    setCanPost(Boolean(cap?.canPost));
    setCanCreate(Boolean(cap?.canCreate));
    setStoryPostBlocked(Boolean(cap?.blocked));
    setStoryPostBlock(cap?.block || null);
  }, []);

  const syncFromCache = useCallback(() => {
    const storiesHit = peekStoriesListSync({ allowStale: true });
    const list = Array.isArray(storiesHit.payload?.data) ? storiesHit.payload.data : [];
    if (storiesHit.payload) {
      setStories(list);
      setLoaded(true);
      setLoading(false);
    }
    const canPostHit = getCacheSync(CACHE_KEYS.storiesCanPost, {
      ttlMs: TTL.storiesCanPost,
      allowStale: true,
    });
    if (canPostHit?.data && typeof canPostHit.data.canPost === "boolean") {
      applyCapability({
        canPost: canPostHit.data.canPost,
        canCreate:
          typeof canPostHit.data.canCreate === "boolean"
            ? canPostHit.data.canCreate
            : canPostHit.data.canPost && !canPostHit.data.blocked,
        blocked: canPostHit.data.blocked === true,
        block: canPostHit.data.block || null,
      });
    }
    return {
      list,
      hasCache: !!storiesHit.payload,
      stale: storiesHit.stale,
    };
  }, [applyCapability]);

  const loadStories = useCallback(
    async (opts = {}) => {
      const force = opts === true || opts?.force === true;

      if (!force) {
        const { hasCache, stale, list } = syncFromCache();
        const canPostHit = getCacheSync(CACHE_KEYS.storiesCanPost, {
          ttlMs: TTL.storiesCanPost,
          allowStale: false,
        });
        const hasFreshCanPost =
          canPostHit?.data && typeof canPostHit.data.canPost === "boolean";
        if (hasCache && !stale && hasFreshCanPost) {
          return list;
        }
        if (hasCache && !stale && !hasFreshCanPost) {
          try {
            const cap = await fetchStoryPostCapability();
            applyCapability(cap);
          } catch {
            // keep syncFromCache state
          }
          return list;
        }
      } else {
        invalidateStoriesListCache();
      }

      if (!force && loadPromiseRef.current) return loadPromiseRef.current;

      const promise = (async () => {
        if (!loaded || force) {
          const { hasCache } = syncFromCache();
          if (!hasCache || force) setLoading(true);
        }

        try {
          const [storiesRes, cap] = await Promise.all([
            fetchStories({ force }).catch(() => ({})),
            fetchStoryPostCapability().catch(() => ({
              canPost: false,
              canCreate: false,
              blocked: false,
              block: null,
            })),
          ]);
          const list = Array.isArray(storiesRes?.data) ? storiesRes.data : [];
          setStories(list);
          applyCapability(cap);
          setLoaded(true);
          return list;
        } catch {
          const { list, hasCache } = syncFromCache();
          if (!hasCache) {
            setStories([]);
            applyCapability({
              canPost: false,
              canCreate: false,
              blocked: false,
              block: null,
            });
          }
          setLoaded(true);
          return hasCache ? list : [];
        } finally {
          setLoading(false);
          loadPromiseRef.current = null;
        }
      })();

      loadPromiseRef.current = promise;
      return promise;
    },
    [syncFromCache, loaded, applyCapability]
  );

  const storyAvatarStates = useMemo(
    () => (STORIES_ENABLED ? buildStoryAvatarStatesFromStories(stories) : {}),
    [stories]
  );

  useEffect(() => {
    if (!STORIES_ENABLED) return undefined;
    let cancelled = false;
    let fallbackTimer = null;

    const scheduleLoad = () => {
      if (cancelled || scheduledRef.current) return;
      scheduledRef.current = true;
      window.removeEventListener(TICKETS_LIST_READY_EVENT, onTicketsReady);
      if (fallbackTimer != null) clearTimeout(fallbackTimer);
      deferNonCriticalWork(() => {
        if (!cancelled) loadStories({ force: false });
      });
    };

    const onTicketsReady = () => scheduleLoad();
    window.addEventListener(TICKETS_LIST_READY_EVENT, onTicketsReady);
    fallbackTimer = setTimeout(() => scheduleLoad(), FALLBACK_LOAD_MS);

    return () => {
      cancelled = true;
      window.removeEventListener(TICKETS_LIST_READY_EVENT, onTicketsReady);
      if (fallbackTimer != null) clearTimeout(fallbackTimer);
    };
  }, [loadStories]);

  useEffect(() => {
    const handler = (e) => {
      const force = e.detail?.force === true;
      if (force) {
        loadStories({ force: true });
      } else {
        syncFromCache();
      }
    };
    window.addEventListener("storyListRefresh", handler);
    return () => window.removeEventListener("storyListRefresh", handler);
  }, [loadStories, syncFromCache]);

  const value = useMemo(
    () => ({
      stories,
      storyAvatarStates,
      canPost,
      canCreate,
      storyPostBlocked,
      storyPostBlock,
      loading,
      loaded,
      refreshStories: () => loadStories({ force: true }),
    }),
    [
      stories,
      storyAvatarStates,
      canPost,
      canCreate,
      storyPostBlocked,
      storyPostBlock,
      loading,
      loaded,
      loadStories,
    ]
  );

  return (
    <StoriesContext.Provider value={value}>{children}</StoriesContext.Provider>
  );
}
