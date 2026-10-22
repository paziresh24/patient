import { buildStarterMessageContent } from "../utils/starterMessage";
import CommentIcon from "@/common/components/icons/comment";
import SendIcon from "../icons/SendIcon";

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
    <div className="box-border flex min-h-[min(58vh,400px)] w-full flex-col items-center justify-center px-4 pb-8 pt-6 [@media(max-width:480px)]:min-h-[min(50vh,340px)] [@media(max-width:480px)]:pt-5" dir="rtl">
      <div className="mb-3.5 flex flex-col items-center gap-2">
        <span className="empty-chat-starter__icon inline-flex h-12 w-12 items-center justify-center rounded-full bg-white text-primary" aria-hidden="true">
          <CommentIcon className="h-7 w-7" />
        </span>
        <p className="m-0 text-[13px] font-medium leading-[1.45] text-slate-500">هنوز پیامی در این گفتگو نیست</p>
      </div>

      {error ? (
        <p className="m-0 mb-3 max-w-[min(100%,360px)] rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-center text-[13px] font-medium leading-normal text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className="empty-chat-starter__card flex w-[min(100%,360px)] flex-col items-stretch gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 [@media(max-width:480px)]:w-[min(100%,320px)] [@media(max-width:480px)]:p-3">
        <div className="flex max-w-full flex-col items-start gap-2 self-start rounded-2xl bg-primary/10 px-3.5 py-3" aria-hidden="true">
          <span className="inline-flex items-center rounded-full bg-white px-2 py-0.5 text-[11px] font-medium leading-[1.35] text-primary">پیش‌نویس</span>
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
          className="empty-chat-starter__send-btn inline-flex min-h-10 cursor-pointer items-center justify-center gap-[7px] self-center rounded-xl border-0 bg-primary px-[18px] text-[13px] font-medium text-white transition-colors active:enabled:bg-primary/90 disabled:cursor-default disabled:opacity-[0.72]"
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
                <SendIcon className="h-4 w-4" />
              </span>
              ارسال این پیام
            </>
          )}
        </button>
      </div>
    </div>
  );
}
