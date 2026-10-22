/**
 * TicketSearchBox – فیلد جستجو با debounce و AbortController
 * جستجو در عنوان تیکت، نام کاربران و متن پیام‌ها
 */

import { useState, useEffect, useCallback, useRef, forwardRef, useImperativeHandle } from "react";
import { getApiUrl } from "../api/client";
import "./TicketSearchBox.css";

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
      className={`ticket-search-box motion-content-enter${
        variant === "compact" ? " ticket-search-box--compact" : ""
      }`}
      dir="rtl"
    >
      <div className="ticket-search-box__island">
        <div className="ticket-search-box__field">
        <span className="ticket-search-box__icon" aria-hidden>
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
          className="ticket-search-box__input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
        />
        {value && !isSearching && (
          <button
            type="button"
            className="ticket-search-box__clear"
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
          <span className="ticket-search-box__spinner" aria-hidden />
        )}
      </div>
      {!hideScopes && (
      <div className="ticket-search-box__scopes" role="group" aria-label="محدوده جستجو">
        {SEARCH_SCOPES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`ticket-search-box__scope${
              (lockedScope || scope) === item.id ? " ticket-search-box__scope--active" : ""
            }`}
            onClick={() => {
              if (lockedScope) return;
              setScope(item.id);
            }}
            aria-pressed={(lockedScope || scope) === item.id}
            disabled={!!lockedScope}
          >
            <span className="ticket-search-box__scope-icon" aria-hidden>
              {item.icon}
            </span>
            <span className="ticket-search-box__scope-label">{item.label}</span>
          </button>
        ))}
      </div>
      )}
      </div>
    </div>
  );
});

export default TicketSearchBox;
