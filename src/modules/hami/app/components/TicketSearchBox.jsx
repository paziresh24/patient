/**
 * TicketSearchBox – فیلد جستجو با debounce و AbortController
 * جستجو در عنوان تیکت، نام کاربران و متن پیام‌ها
 */

import { useState, useEffect, useCallback, useRef, forwardRef, useImperativeHandle } from "react";
import { getApiUrl } from "../api/client";
import cn from "@/common/utils/classNames";

const DEBOUNCE_MS = 300;

const SEARCH_SCOPES = [
  {
    id: "all",
    label: "همه",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.35-4.35" />
      </svg>
    ),
  },
  {
    id: "titles",
    label: "عنوان",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 6h16M4 12h10M4 18h14" />
      </svg>
    ),
  },
  {
    id: "users",
    label: "کاربر",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    id: "messages",
    label: "پیام",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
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
        compact ? "p-0" : "px-2 pb-1.5 min-[421px]:px-2.5 min-[421px]:pb-2"
      )}
      dir="rtl"
    >
      <div
        className={cn(
          "flex flex-col",
          compact
            ? "gap-0"
            : "gap-[7px] rounded-2xl border border-white/50 bg-white/90 p-2 shadow-card backdrop-blur-[14px] min-[421px]:gap-2 min-[421px]:rounded-[18px] min-[421px]:p-2.5"
        )}
      >
        <div className="relative">
        <span
          className={cn(
            "pointer-events-none absolute top-1/2 inline-flex -translate-y-1/2 text-slate-400 transition-colors duration-200 group-focus-within:text-primary",
            compact ? "start-2.5" : "start-2.5 min-[421px]:start-[11px]"
          )}
          aria-hidden
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
        </span>
        <input
          ref={inputRef}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          className={cn(
            "w-full border text-start text-slate-800 outline-none transition-[border-color,box-shadow,background-color] duration-200 placeholder:text-slate-400",
            compact
              ? "min-h-[38px] rounded-xl border-slate-200 bg-white/80 py-[7px] ps-[34px] pe-8 text-[0.8125rem] hover:border-primary/20 hover:bg-white/90 focus:border-primary/40 focus:bg-white focus:shadow-[0_0_0_3px_rgba(56,97,251,0.1)]"
              : "rounded-xl border-white/50 bg-white/50 py-2 ps-8 pe-8 text-xs backdrop-blur-[8px] hover:border-blue-300/50 hover:bg-white/60 focus:border-primary/35 focus:bg-white/70 focus:shadow-[0_0_0_2px_rgba(56,97,251,0.12)] min-[421px]:rounded-[14px] min-[421px]:py-[9px] min-[421px]:ps-9 min-[421px]:pe-9 min-[421px]:text-[0.8125rem]"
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
            className={cn(
              "absolute top-1/2 -mt-[13px] flex size-[26px] items-center justify-center rounded-full border border-white/50 bg-white/40 p-0 text-slate-400 backdrop-blur-[6px] transition duration-150 hover:bg-white/60 hover:text-slate-800 active:scale-95",
              compact ? "end-[7px]" : "end-[7px] min-[421px]:end-2"
            )}
            onClick={clearSearch}
            aria-label="پاک کردن جستجو"
            title="پاک کردن"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
        {isSearching && (
          <span
            className={cn(
              "absolute top-1/2 -mt-[7px] size-3.5 animate-spin rounded-full border-2 border-primary/15 border-t-primary [animation-duration:0.6s]",
              compact ? "end-[7px]" : "end-[7px] min-[421px]:end-2.5"
            )}
            aria-hidden
          />
        )}
      </div>
      {!hideScopes && (
      <div className="flex flex-wrap items-center justify-end gap-[5px]" role="group" aria-label="محدوده جستجو">
        {SEARCH_SCOPES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              "group/scope inline-flex flex-row items-center gap-[3px] whitespace-nowrap rounded-full border px-2 py-1 text-[0.625rem] font-bold backdrop-blur-[6px] transition duration-150 active:scale-[0.97] min-[421px]:gap-1 min-[421px]:px-[9px] min-[421px]:py-[5px] min-[421px]:text-[0.6875rem] max-[360px]:px-2 max-[360px]:py-1.5",
              (lockedScope || scope) === item.id
                ? "border-primary/20 bg-blue-100/90 text-primary shadow-[0_1px_6px_rgba(56,97,251,0.12)]"
                : "border-white/40 bg-white/30 text-slate-500 hover:border-blue-300/50 hover:bg-white/50 hover:text-primary"
            )}
            onClick={() => {
              if (lockedScope) return;
              setScope(item.id);
            }}
            aria-pressed={(lockedScope || scope) === item.id}
            disabled={!!lockedScope}
          >
            <span
              className={cn(
                "inline-flex items-center justify-center transition-opacity duration-150",
                (lockedScope || scope) === item.id ? "opacity-100" : "opacity-80"
              )}
              aria-hidden
            >
              {item.icon}
            </span>
            <span className="max-[360px]:hidden">{item.label}</span>
          </button>
        ))}
      </div>
      )}
      </div>
    </div>
  );
});

export default TicketSearchBox;
