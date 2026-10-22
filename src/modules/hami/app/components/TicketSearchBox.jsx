/**
 * TicketSearchBox – فیلد جستجو با debounce و AbortController
 * جستجو در عنوان تیکت، نام کاربران و متن پیام‌ها
 */

import { useState, useEffect, useCallback, useRef, forwardRef, useImperativeHandle } from "react";
import { getApiUrl } from "../api/client";
import cn from "@/common/utils/classNames";
import SearchIcon from "@/common/components/icons/search";
import CloseIcon from "@/common/components/icons/close";
import UsersIcon from "@/common/components/icons/users";
import ChatIcon from "@/common/components/icons/chat";
import ListLinesIcon from "../icons/ListLinesIcon";

const DEBOUNCE_MS = 300;

const SCOPE_ICON = "h-4 w-4";
const SEARCH_SCOPES = [
  { id: "all", label: "همه", icon: <SearchIcon className={SCOPE_ICON} /> },
  { id: "titles", label: "عنوان", icon: <ListLinesIcon className={SCOPE_ICON} /> },
  { id: "users", label: "کاربر", icon: <UsersIcon className={SCOPE_ICON} /> },
  { id: "messages", label: "پیام", icon: <ChatIcon className={SCOPE_ICON} /> },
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
    placeholder = "جستجو در گفتگوها، کاربران و پیام‌ها",
  },
  ref
) {
  const lockedScope = fixedScope || null;
  const [value, setValue] = useState(initialQuery || "");
  const [scope, setScope] = useState(lockedScope || initialScope || "all");
  const [isSearching, setIsSearching] = useState(false);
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
  }), []);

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
            onSearchResultRef.current?.({ sections: [], query, scope, page: 1 });
          }
        })
        .catch((err) => {
          if (err.name === "AbortError") return;
          console.error("Ticket search error:", err);
          onSearchResultRef.current?.({ sections: [], query, scope, page: 1 });
        })
        .finally(() => {
          if (!signal.aborted) setIsSearching(false);
        });
    }, DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value, scope, lockedScope]);

  return (
    <div
      className={cn(
        "ticket-search-box motion-content-enter group relative flex shrink-0 flex-col items-stretch bg-transparent",
        compact ? "p-0" : "px-2.5 pb-2"
      )}
      dir="rtl"
    >
      <div className={cn("flex flex-col", compact ? "gap-0" : "gap-2")}>
        <div className="relative">
          <span
            className="pointer-events-none absolute start-3 top-1/2 inline-flex -translate-y-1/2 text-slate-400 transition-colors duration-200 group-focus-within:text-primary"
            aria-hidden
          >
            <SearchIcon className="h-5 w-5" />
          </span>
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            className={cn(
              "w-full border border-slate-200 bg-white text-start text-slate-900 outline-none transition-colors duration-150 placeholder:text-slate-400 focus:border-primary",
              compact
                ? "min-h-[40px] rounded-xl py-[7px] ps-10 pe-9 text-[0.875rem]"
                : "min-h-[44px] rounded-xl py-2.5 ps-10 pe-10 text-[0.9375rem]"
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
              className="absolute end-2 top-1/2 -mt-[14px] flex size-7 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-400 transition-colors duration-150 active:bg-black/[0.06]"
              onClick={clearSearch}
              aria-label="پاک کردن جستجو"
              title="پاک کردن"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
          {isSearching && (
            <span
              className="absolute end-3 top-1/2 -mt-[7px] size-3.5 animate-spin rounded-full border-2 border-primary/15 border-t-primary [animation-duration:0.6s]"
              aria-hidden
            />
          )}
        </div>
        {!hideScopes && (
          <div className="flex flex-wrap items-center justify-start gap-1.5" role="group" aria-label="محدوده جستجو">
            {SEARCH_SCOPES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn(
                  "group/scope inline-flex h-8 cursor-pointer flex-row items-center gap-1 whitespace-nowrap rounded-full border px-3 text-[13px] transition-colors duration-150 [font-family:inherit]",
                  (lockedScope || scope) === item.id
                    ? "border-primary bg-primary text-white"
                    : "border-slate-200 bg-white text-slate-700 active:bg-slate-50"
                )}
                onClick={() => {
                  if (lockedScope) return;
                  setScope(item.id);
                }}
                aria-pressed={(lockedScope || scope) === item.id}
                disabled={!!lockedScope}
              >
                <span className="inline-flex items-center justify-center" aria-hidden>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});

export default TicketSearchBox;
