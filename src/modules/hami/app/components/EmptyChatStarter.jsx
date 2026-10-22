import { buildStarterMessageContent } from "../utils/starterMessage";

export default function EmptyChatStarter({
  displayName = "کاربر",
  onSend,
  sending = false,
  disabled = false,
  error = null,
}) {
  const previewText = buildStarterMessageContent(displayName);
  const isDisabled = disabled || sending || typeof onSend !== "function";

  return (
    <div className="box-border flex min-h-[min(58vh,400px)] w-full flex-col items-center justify-center px-4 pb-8 pt-6 max-[480px]:min-h-[min(50vh,340px)] max-[480px]:pt-5" dir="rtl">
      <div className="mb-3.5 flex flex-col items-center gap-2">
        <span className="empty-chat-starter__icon inline-flex h-[46px] w-[46px] items-center justify-center rounded-full border border-white/50 bg-white/90 text-primary shadow-[0_2px_12px_rgba(56,97,251,0.08)] backdrop-blur-md" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
          </svg>
        </span>
        <p className="m-0 text-[0.8125rem] font-semibold leading-[1.45] text-slate-500">هنوز پیامی در این گفتگو نیست</p>
      </div>

      {error ? (
        <p className="m-0 mb-3 max-w-[min(100%,360px)] rounded-xl border border-red-200/70 bg-red-50/90 px-3 py-2.5 text-center text-[0.8125rem] font-semibold leading-normal text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="empty-chat-starter__card flex w-[min(100%,360px)] flex-col items-stretch gap-3 rounded-[22px] border border-white/50 bg-white/90 p-3.5 shadow-[0_4px_16px_rgba(56,97,251,0.08)] backdrop-blur-md max-[480px]:w-[min(100%,320px)] max-[480px]:p-3">
        <div className="flex max-w-full flex-col items-start gap-2 self-start rounded-[18px] border border-blue-200/55 bg-blue-100/90 px-3.5 py-3 shadow-[0_2px_12px_rgba(56,97,251,0.1)] rounded-br-md" aria-hidden="true">
          <span className="inline-flex items-center rounded-full border border-white/45 bg-white/70 px-2 py-0.5 text-[0.6875rem] font-bold leading-[1.35] text-primary shadow-[0_1px_6px_rgba(15,23,42,0.05)]">پیش‌نویس</span>
          <span className="flex flex-col gap-1 text-[0.9rem] leading-[1.6] text-slate-900">
            {previewText.split("\n").map((line, index) => (
              <span key={index} className="block">
                {line}
              </span>
            ))}
          </span>
        </div>

        <button
          type="button"
          className="empty-chat-starter__send-btn inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-[7px] self-center rounded-full border border-white/20 bg-primary px-[18px] text-[0.8125rem] font-bold text-white shadow-[0_2px_12px_rgba(56,97,251,0.24)] transition-all hover:enabled:brightness-105 active:enabled:scale-[0.97] disabled:cursor-default disabled:opacity-[0.72]"
          onClick={onSend}
          disabled={isDisabled}
          aria-label="ارسال پیام پیشنهادی برای شروع گفتگو"
        >
          {sending ? (
            <>
              <span className="h-[13px] w-[13px] animate-spin rounded-full border-2 border-white/35 border-t-white" aria-hidden="true" />
              در حال ارسال...
            </>
          ) : (
            <>
              <span className="inline-flex items-center justify-center" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
              </span>
              ارسال این پیام
            </>
          )}
        </button>
      </div>
    </div>
  );
}
