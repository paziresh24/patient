import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { t, tf } from '../messages';
import { toPersianNumber } from '../utils/dates';
import { sanitizePlainUserInput } from './patientInfo/utils';

const SEARCH_DEBOUNCE_MS = 180;

/** Patient search (name, national code, cell, ref id, tracking code); calendar mode adds prev/next match buttons. */
export const SearchField = memo(function SearchField({
  value,
  onChange,
  matchIndex = 0,
  matchCount = 0,
  onNextMatch,
  onPrevMatch,
}: {
  value: string;
  onChange: (value: string) => void;
  matchIndex?: number;
  matchCount?: number;
  onNextMatch?: () => void;
  onPrevMatch?: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const showNav = matchCount > 0 && Boolean(onNextMatch && onPrevMatch);
  const canNavigate = matchCount > 1;

  // parent cleared / restored the committed query (empty-state CTA)
  useEffect(() => setDraft(value), [value]);

  useEffect(() => {
    const next = draft.trim();
    if (next === value.trim()) return undefined;
    if (!next) {
      onChange('');
      return undefined;
    }
    const timer = window.setTimeout(() => onChange(next), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [draft, value, onChange]);

  return (
    <div className="overflow-hidden rounded-2xl bg-white">
      <div>
        <label className="flex h-14 items-center gap-2 px-4 focus-within:ring-2 focus-within:ring-inset focus-within:ring-primary/30">
          <Search size={20} strokeWidth={1.8} className="shrink-0 text-[#8a8a8a]" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={draft}
            onChange={event => setDraft(sanitizePlainUserInput(event.target.value, 80))}
            onKeyDown={event => {
              if (!showNav || !canNavigate || event.key !== 'Enter') return;
              event.preventDefault();
              if (event.shiftKey) onPrevMatch?.();
              else onNextMatch?.();
            }}
            placeholder={t('listSearch', 'placeholder')}
            aria-label={t('listSearch', 'ariaLabel')}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[#222] outline-none placeholder:text-[#a3a3a3] [&::-webkit-search-cancel-button]:hidden"
          />
          {draft.trim() ? (
            <button
              type="button"
              onClick={() => {
                setDraft('');
                onChange('');
                window.requestAnimationFrame(() => inputRef.current?.focus());
              }}
              aria-label={t('listSearch', 'clearAria')}
              className="-me-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#8a8a8a] active:bg-black/[0.06]"
            >
              <X size={18} strokeWidth={1.8} aria-hidden />
            </button>
          ) : null}
        </label>
      </div>
      {showNav ? (
        <div
          className="flex items-center justify-between border-t border-black/[0.06] px-4 py-1"
          role="group"
          aria-label={t('listSearch', 'navAriaLabel')}
        >
          <span className="text-[13px] text-[#767c86]" aria-live="polite">
            {tf('listSearch', 'matchCount', {
              current: toPersianNumber(Math.min(Math.max(matchIndex, 0), Math.max(matchCount - 1, 0)) + 1),
              total: toPersianNumber(matchCount),
            })}
          </span>
          <span className="flex items-center">
            <button
              type="button"
              onClick={onPrevMatch}
              disabled={!canNavigate}
              aria-label={t('listSearch', 'prevMatchAria')}
              className="flex h-11 w-11 items-center justify-center rounded-full text-primary active:bg-black/[0.06] disabled:opacity-40"
            >
              <ChevronUp size={20} strokeWidth={1.8} aria-hidden />
            </button>
            <button
              type="button"
              onClick={onNextMatch}
              disabled={!canNavigate}
              aria-label={t('listSearch', 'nextMatchAria')}
              className="flex h-11 w-11 items-center justify-center rounded-full text-primary active:bg-black/[0.06] disabled:opacity-40"
            >
              <ChevronDown size={20} strokeWidth={1.8} aria-hidden />
            </button>
          </span>
        </div>
      ) : null}
    </div>
  );
});
