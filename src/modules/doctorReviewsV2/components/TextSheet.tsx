import { useEffect, useState } from 'react';
import { BottomSheet } from './BottomSheet';
import { TONAL } from './styles';

interface TextSheetProps {
  open: boolean;
  title: string;
  placeholder: string;
  submitLabel: string;
  initialText?: string;
  /** Minimum trimmed length before the button turns on (the report endpoint wants 10). */
  minLength?: number;
  busy?: boolean;
  onSubmit: (text: string) => void;
  onClose: () => void;
}

/** The «پاسخ به نظر» / «گزارش نظر» sheet: grabber, title, textarea, a grey button until something is typed, then tonal. */
export const TextSheet = ({ open, title, placeholder, submitLabel, initialText = '', minLength = 1, busy, onSubmit, onClose }: TextSheetProps) => {
  const [text, setText] = useState(initialText);
  useEffect(() => {
    if (open) setText(initialText);
  }, [open, initialText]);
  const ready = text.trim().length >= minLength && !busy;

  return (
    <BottomSheet open={open} onClose={onClose} label={title}>
      <h2 className="m-0 text-lg font-bold text-[#2b2f33]">{title}</h2>
      <textarea
        aria-label={title}
        value={text}
        onChange={event => setText(event.target.value)}
        rows={5}
        placeholder={placeholder}
        className="min-h-[9rem] w-full resize-none rounded-xl border border-[#e2e8f0] bg-white p-4 text-base text-[#2b2f33] outline-none focus:border-primary focus:ring-[3px] focus:ring-[#eff4ff]"
      />
      <div className="flex items-center gap-4">
        <button
          type="button"
          disabled={!ready}
          onClick={() => onSubmit(text.trim())}
          className={`min-h-[3.5rem] flex-1 rounded-xl font-bold ${ready ? TONAL : 'cursor-not-allowed bg-[#e2e8f0] text-[#6c757d]'}`}
        >
          {busy ? 'در حال ارسال…' : submitLabel}
        </button>
        <button type="button" onClick={onClose} className="bg-transparent px-3 text-[#2b2f33]">
          انصراف
        </button>
      </div>
    </BottomSheet>
  );
};
