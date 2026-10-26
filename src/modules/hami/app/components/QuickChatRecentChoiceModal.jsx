/**
 * QuickChatRecentChoiceModal – ask to continue a recent chat or create a new one.
 */

import Modal from "@/common/components/atom/modal";
import QuickChatIcon from "./QuickChatIcon";
import { getQuickChatTicketTitle } from "../utils/quickChatRecent";

function getUserDisplayName(user) {
  return user?.full_name || user?.name || "بدون نام";
}

const BTN =
  "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-0 px-3.5 py-[11px] text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-70";

export default function QuickChatRecentChoiceModal({
  isOpen,
  onClose,
  user,
  recentTicket,
  onContinue,
  onCreateNew,
  creating = false,
}) {
  if (!isOpen || !user?.remote_id || !recentTicket?.id) return null;

  const displayName = getUserDisplayName(user);
  const ticketTitle = getQuickChatTicketTitle(recentTicket);

  return (
    <Modal name="quick-chat-recent"
      isOpen
      onClose={onClose}
      dismissible={!creating}
      title={
        <span className="inline-flex items-center gap-2 text-primary">
          <QuickChatIcon size={18} />
          <span id="quick-chat-choice-title" className="text-[0.9375rem] font-medium leading-[1.4] text-slate-900">
            گفت‌وگوی سریع با {displayName}
          </span>
        </span>
      }
    >
      <div dir="rtl" role="dialog" aria-modal="true" aria-labelledby="quick-chat-choice-title">
        <p className="m-0 text-sm leading-[1.7] text-slate-600">
          شما گفتگوی قبلی با عنوان «
          <strong className="font-medium text-slate-900">{ticketTitle}</strong>
          » دارید. مایلید همان گفتگو را ادامه دهید یا گفتگوی جدید بسازید؟
        </p>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            className={`${BTN} bg-primary text-white hover:enabled:bg-[#2f54e6]`}
            onClick={() => onContinue?.(recentTicket.id)}
            disabled={creating}
          >
            ادامه همان گفتگو
          </button>
          <button
            type="button"
            className={`${BTN} bg-primary/[0.08] text-primary hover:enabled:bg-primary/[0.14]`}
            onClick={onCreateNew}
            disabled={creating}
          >
            {creating ? (
              <>
                <span
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/25 border-t-primary"
                  aria-hidden
                />
                در حال ایجاد...
              </>
            ) : (
              "گفتگوی جدید"
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}
