/**
 * TicketSearchBox – فیلد جستجو با debounce و AbortController
 * جستجو در عنوان تیکت، نام کاربران و متن پیام‌ها
 */

import Loading from "@/common/components/atom/loading";
import { useState, useEffect, useCallback, useRef, forwardRef, useImperativeHandle } from "react";
import { getApiUrl } from "../api/client";
import cn from "@/common/utils/classNames";
import SearchIcon from "@/common/components/icons/search";
import CloseIcon from "@/common/components/icons/close";
import PillTabs from "./PillTabs";

const DEBOUNCE_MS = 300;

const SEARCH_SCOPES = [
  { id: "all", label: "همه" },
  { id: "titles", label: "گفت‌وگوها" },
  { id: "users", label: "افراد" },
  { id: "messages", label: "پیام‌ها" },
];

const TicketSearchBox = forwardRef(function TicketSearchBox(
  {
    initialQuery = "",
    initialScope = "all",
    fixedScope = null,
    hideScopes = false,
    variant = "default",
    onSearchStart,
    onSearchResult,
    onSearchClear,
    placeholder = "جستجو در گفت‌وگوها، کاربران و پیام‌ها",
  },
  ref
) {
  const lockedScope = fixedScope || null;
  const [value, setValue] = useState(initialQuery || "");
  const [scope, setScope] = useState(lockedScope || initialScope || "all");
  const [isSearching, setIsSearching] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const compact = variant === "compact";
  const inputRef = useRef(null);
  const debounceRef = useRef(null);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    if (lockedScope) setScope(lockedScope);
  }, [lockedScope]);

  useImperativeHandle(ref, () => ({
    focus: () => {
      const input = inputRef.current;
      if (!input) return;
      input.focus({ preventScroll: true });
    },
    retry: () => setRetryTick((n) => n + 1),
  }), []);

  // a search that answers after the box closed must not fill the next, clean search
  useEffect(() => () => abortControllerRef.current?.abort(), []);

  const onSearchStartRef = useRef(onSearchStart);
  const onSearchResultRef = useRef(onSearchResult);
  const onSearchClearRef = useRef(onSearchClear);
  onSearchStartRef.current = onSearchStart;
  onSearchResultRef.current = onSearchResult;
  onSearchClearRef.current = onSearchClear;

  const clearSearch = useCallback(() => {
    setValue("");
    abortControllerRef.current?.abort();
    setIsSearching(false);
    onSearchClearRef.current?.();
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = value.trim();
    if (!trimmed) {
      onSearchClearRef.current?.();
      return;
    }
    if (trimmed.length < 3) {
      abortControllerRef.current?.abort();
      setIsSearching(false);
      onSearchClearRef.current?.();
      return;
    }
    debounceRef.current = setTimeout(() => {
      const query = trimmed;
      if (!query) {
        onSearchClearRef.current?.();
        return;
      }
      abortControllerRef.current?.abort();
      abortControllerRef.current = new AbortController();
      const signal = abortControllerRef.current.signal;
      setIsSearching(true);
      onSearchStartRef.current?.();
      const params = new URLSearchParams();
      params.set("q", query);
      params.set("hostname", window.location.hostname || "");
      params.set("scope", lockedScope || scope || "all");
      params.set("page", "1");
      const url = getApiUrl(`/tickets/search?${params.toString()}`);
      fetch(url, {
        method: "GET",
        credentials: "include",
        headers: { "Cache-Control": "no-cache" },
        signal,
      })
        .then((res) => (signal.aborted ? null : res))
        .then(async (res) => {
          if (!res || signal.aborted) return null;
          return res.ok ? res.json() : null;
        })
        .then((data) => {
          if (signal.aborted) return;
          if (data?.status === "OK" && data?.data) {
            onSearchResultRef.current?.({ ...data.data, query });
          } else {
            onSearchResultRef.current?.({ sections: [], query, scope, page: 1, error: true });
          }
        })
        .catch((err) => {
          if (err.name === "AbortError") return;
          console.error("Ticket search error:", err);
          onSearchResultRef.current?.({ sections: [], query, scope, page: 1, error: true });
        })
        .finally(() => {
          if (!signal.aborted) setIsSearching(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value, scope, lockedScope, retryTick]);

  return (
    <div
      className={cn(
        "ticket-search-box motion-content-enter group relative flex shrink-0 flex-col items-stretch bg-transparent",
        compact ? "p-0" : "px-3"
      )}
      dir="rtl"
    >
      <div className={cn("flex flex-col", compact ? "gap-0" : "gap-1.5")}>
        <div className="relative">
          <span
            className="pointer-events-none absolute start-2.5 top-1/2 inline-flex -translate-y-1/2 text-slate-400"
            aria-hidden
          >
            <SearchIcon className="h-[18px] w-[18px]" />
          </span>
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            className={cn(
              "h-9 w-full appearance-none rounded-[10px] border-0 bg-slate-100 pe-9 ps-9 text-start text-[15px] text-slate-900 shadow-none outline-none ring-0 placeholder:text-slate-400 focus:outline-none focus:ring-0 focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
            )}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            autoComplete="off"
          />
          {value && !isSearching && (
            <button
              type="button"
              className="absolute end-1.5 top-1/2 -mt-[12px] flex size-6 cursor-pointer items-center justify-center rounded-full border-0 bg-slate-400 p-0 text-white transition-colors duration-150 before:absolute before:-inset-2 active:bg-slate-500"
              onClick={clearSearch}
              aria-label="پاک کردن جستجو"
              title="پاک کردن"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          )}
          {isSearching && (
            <Loading width={20} height={20} className="absolute end-3 top-1/2 -mt-2.5" />
          )}
        </div>
        {!hideScopes && (
          <PillTabs
            className="mb-2 mt-2.5"
            label="محدوده جستجو"
            value={lockedScope || scope}
            onChange={lockedScope ? undefined : setScope}
            items={SEARCH_SCOPES}
          />
        )}
      </div>
    </div>
  );
});

export default TicketSearchBox;
