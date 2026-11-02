/**
 * پیشنهاد انتقال گفت‌وگو به بیمار — فقط برای صاحب گفت‌وگوی ویزیت آنلاین، وقتی سرور بگوید
 * شماره‌ی بیمار نوبت با شماره‌ی ثبت‌کننده فرق دارد و بیمار حساب دارد.
 * «نه، ممنون» برای همین گفت‌وگو روی همین دستگاه نگه داشته می‌شود.
 */
import { useEffect, useState } from "react";
import Button from "@/common/components/atom/button";
import { useNavigate } from "../router";
import { getTransferSuggestion } from "../api/ticketTransfer";
import { CACHE_KEYS, getCacheSync, setCache } from "../utils/appDataCache";
import { showSuccessToast } from "../utils/notifications";
import { toPersianDigits } from "../utils/persianDate";
import TransferChatForm from "./TransferChatForm";

const dismissKey = (ticketId) => `hami_transfer_suggestion_dismissed_${ticketId}`;

function isDismissed(ticketId) {
  try {
    return localStorage.getItem(dismissKey(ticketId)) === "1";
  } catch {
    return false;
  }
}

const answerKey = (ticketId) => CACHE_KEYS.ticketData(`transfer:${ticketId}`);

/** the device's last answer: the card is in the first frame instead of pushing in a moment later */
function readSavedAnswer(ticketId) {
  return ticketId ? getCacheSync(answerKey(ticketId), { allowStale: true })?.data?.masked ?? null : null;
}

export default function TransferSuggestionCard({ ticket, ticketId }) {
  const navigate = useNavigate();
  const [answer, setAnswer] = useState({ key: null, masked: null });
  const [formOpen, setFormOpen] = useState(false);

  const ticketKey = ticket?.id ?? ticketId;
  const ownerId = ticket?.owner?.remote_id;
  const viewerId = ticket?.viewer_remote_id;
  // فقط صاحب گفت‌وگو؛ سرور هم همین را دوباره می‌سنجد
  const isOwner = ownerId != null && viewerId != null && Number(ownerId) === Number(viewerId);
  const masked =
    !isOwner || isDismissed(ticketKey)
      ? null
      : answer.key === ticketKey
        ? answer.masked
        : readSavedAnswer(ticketKey);

  useEffect(() => {
    if (!ticketKey || !isOwner || isDismissed(ticketKey)) return undefined;
    let cancelled = false;
    getTransferSuggestion(ticketKey)
      .then((r) => {
        const next = r?.suggest && r.masked_mobile ? r.masked_mobile : null;
        setCache(answerKey(ticketKey), { masked: next }).catch(() => {});
        if (!cancelled) setAnswer({ key: ticketKey, masked: next });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [ticketKey, isOwner]);

  if (!masked) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(dismissKey(ticketKey), "1");
    } catch {
      // ignore
    }
    setAnswer({ key: ticketKey, masked: null });
  };

  const last4 = toPersianDigits(masked.slice(-4));

  return (
    <>
      <div
        className="mx-3 my-2 rounded-2xl border border-primary/30 bg-white px-3.5 py-3 text-slate-900 shadow-[0_2px_8px_rgba(56,97,251,0.1)]"
        role="region"
        aria-label="پیشنهاد انتقال گفت‌وگو"
      >
        <b className="block text-[13px]">این نوبت برای شخص دیگری است؟</b>
        <p className="mb-2.5 mt-1 text-xs leading-[1.8] text-slate-500">
          شماره‌ی بیمار در این نوبت (که به {last4} ختم می‌شود) با شماره‌ی شما فرق دارد. اگر بیمار شخص
          دیگری است، گفت‌وگو را به خودش منتقل کنید تا پیام‌های پزشک را مستقیم ببیند.
        </p>
        <div className="flex gap-2">
          <Button size="sm" className="h-10 flex-1 rounded-xl text-[13px] font-medium" onClick={() => setFormOpen(true)}>
            انتقال به بیمار
          </Button>
          <Button
            size="sm"
            variant="text"
            className="h-10 flex-1 rounded-xl bg-slate-100 text-[13px] font-medium text-slate-500 hover:bg-slate-200 active:bg-slate-200"
            onClick={dismiss}
          >
            نه، ممنون
          </Button>
        </div>
      </div>
      <TransferChatForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        ticketId={ticketKey}
        bookedPatientMobile={`شماره‌ای که به ${last4} ختم می‌شود`}
        onDone={() => {
          setFormOpen(false);
          showSuccessToast("گفت‌وگو منتقل شد.");
          navigate("/");
        }}
      />
    </>
  );
}
