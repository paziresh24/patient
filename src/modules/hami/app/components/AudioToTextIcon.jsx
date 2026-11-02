import classNames from "@/common/utils/classNames";

/** آیکن «تبدیل صوت به متن» — حرف «آ» با فلش، مثل دکمه‌ی تلگرام */
export default function AudioToTextIcon({ size = 16, className = "" }) {
  return (
    <span
      className={classNames("audio-to-text-glyph inline-flex items-center gap-px font-bold leading-none", className)}
      style={{ fontSize: Math.round(size * 0.9) }}
      aria-hidden
    >
      <span className="audio-to-text-glyph__letter">آ</span>
      <svg width={Math.round(size * 0.6)} height={Math.round(size * 0.6)} viewBox="0 0 24 24" fill="none">
        <path d="M19 12H5M11 6l-6 6 6 6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
