import Paziresh24Logo from "./icons/Paziresh24Logo";
import P24Collapsible from "./P24Collapsible";
import CloseIcon from "@/common/components/icons/close";
import classNames from "@/common/utils/classNames";
import { betaP24SenderEnabled } from "../utils/betaP24Sender";
import { useNarrowScreen } from "../utils/betaCompactTop";

/**
 * نوار راهنمای بالای گفت‌وگو (فیلد tip گفت‌وگو، مثل پیام خوش‌آمد ویزیت آنلاین).
 * کارت تخت سایت؛ در حالت p24 مثل یک پیام وسط جریان گفت‌وگو، با نشان و اسم در خط اول.
 * card: وقتی داده شود (کارت خوش‌آمد پایلوت ov_welcome)، به‌جای متن ساده رندر می‌شود؛
 * کارت همیشه کامل دیده می‌شود، بدون برش سه‌خطی/جزئیات بیشتر موبایل، با نشان و اسم
 * «پذیرش۲۴» بالایش (طرح v5: رنگ‌بندی پیام‌های پذیرش۲۴ در حامی).
 */
export default function ChatTipBanner({ text, card = null, onDismiss, p24 = betaP24SenderEnabled, hideClose = false }) {
  const narrowScreen = useNarrowScreen();
  if (!text && !card) return null;
  const showP24Header = p24 && !card;
  // متن بلند سه خط اول، با «جزئیات بیشتر» — فقط برای متن ساده، نه کارت
  const collapsible = !card && hideClose && narrowScreen;
  return (
    <div
      className={classNames(
        "mx-2.5 mb-3 flex animate-doctor-fade-up items-start justify-between gap-2.5 rounded-[18px] border-0 bg-white px-3.5 py-2.5 text-[14px] leading-[1.55] text-slate-800 shadow-[0_1px_1.5px_rgba(0,0,0,0.12)]",
        p24 || card ? "relative mx-auto w-fit max-w-[85%] font-normal" : "sticky top-2 z-[4] font-medium",
        hideClose && "flex-col items-stretch",
        // کارت خوش‌آمد (طرح v5): آبی کم‌رنگ مثل پیام‌های پذیرش۲۴، در جریان گفت‌وگو، نه چسبیده بالای صفحه
        card && "!max-w-[min(420px,92%)] rounded-2xl border border-solid border-[rgba(56,97,251,0.16)] !bg-[linear-gradient(135deg,rgba(56,97,251,0.1)_0%,rgba(56,97,251,0.04)_100%)] px-4 py-3 !shadow-none"
      )}
      role="note"
      aria-live="polite"
    >
      {showP24Header ? (
        <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
          <span className="mb-1 flex items-center gap-1">
            <Paziresh24Logo size={16} />
            <b className="font-medium text-slate-900">پذیرش۲۴</b>
          </span>
          {collapsible ? <P24Collapsible as="span">{text}</P24Collapsible> : text}
        </span>
      ) : card ? (
        <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
          <span className="mb-1.5 flex items-center gap-1 text-[12px] text-[#3861fb]">
            <Paziresh24Logo size={16} />
            <b className="font-medium">پذیرش۲۴</b>
          </span>
          {card}
        </span>
      ) : (
        <span className="min-w-0 flex-1 whitespace-pre-wrap break-words">{text}</span>
      )}
      {hideClose ? null : (
        <button
          type="button"
          className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-slate-500 active:bg-black/[0.06]"
          onClick={onDismiss}
          aria-label="بستن راهنما"
          title="بستن"
        >
          <CloseIcon className="pointer-events-none block h-4 w-4" />
        </button>
      )}
    </div>
  );
}
