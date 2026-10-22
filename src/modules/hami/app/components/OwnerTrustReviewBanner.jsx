import { useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import classNames from "@/common/utils/classNames";
import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import { submitOwnerTrustVote } from "../api/ownerTrust";
import { toUserMessage } from "../utils/userMessage";

const GENERIC_OPTIONS = [
  { id: 1, label: "مزاحمت یا محتوای جنسی نامرتبط با درمان" },
  { id: 2, label: "درخواست دارو یا نسخه بدون انجام ویزیت/ارزیابی پزشکی کافی" },
  { id: 3, label: "تهدید، توهین یا رفتار آزاردهنده" },
  { id: 4, label: "رفتار مشکوک دیگری" },
  { id: 5, label: "خیر، رفتار مشکوکی مشاهده نکردم" },
];

const TARGETED_PROMPTS = {
  prescription_abuse: {
    title: "ارزیابی درخواست دارو",
    body: "فعالیت این کاربر از نظر درخواست دارو و نسخه مشکوک گزارش شده است.",
    question:
      "آیا این کاربر از شما درخواست دارو یا نسخه داشته، بدون اینکه ویزیت یا ارزیابی پزشکی کافی انجام شده باشد؟",
    yesLabel: "بله، درخواست دارو بدون ویزیت کافی داشته",
    noLabel: "خیر، چنین درخواستی نداشته",
    optionId: 2,
  },
  sexual_harassment: {
    title: "ارزیابی رفتار نامناسب",
    body: "فعالیت این کاربر از نظر مزاحمت یا محتوای جنسی نامرتبط با درمان مشکوک گزارش شده است.",
    question: "آیا در تعامل با این کاربر مزاحمت یا محتوای جنسی نامرتبط با درمان مشاهده کرده‌اید؟",
    yesLabel: "بله، مشاهده کردم",
    noLabel: "خیر، مشاهده نکردم",
    optionId: 1,
  },
  threat_insult: {
    title: "ارزیابی رفتار آزاردهنده",
    body: "فعالیت این کاربر از نظر تهدید، توهین یا رفتار آزاردهنده مشکوک گزارش شده است.",
    question: "آیا در تعامل با این کاربر تهدید، توهین یا رفتار آزاردهنده مشاهده کرده‌اید؟",
    yesLabel: "بله، مشاهده کردم",
    noLabel: "خیر، مشاهده نکردم",
    optionId: 3,
  },
};

const bannerCls =
  "mx-3 mb-2 flex max-h-[55dvh] flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-xl border-[1.5px] border-amber-500/35 bg-amber-50 px-4 py-3.5 shadow-[0_1px_4px_rgba(245,158,11,0.08)]";
const titleCls = "m-0 text-[0.9rem] font-bold text-amber-800";
const textCls = "m-0 text-[0.8125rem] leading-[1.6] text-slate-900";
const questionCls = "m-0 text-[0.8125rem] font-semibold text-amber-800";
const optionCls =
  "cursor-pointer rounded-lg border border-amber-600/45 bg-white px-3 py-2.5 text-start text-[0.8125rem] leading-normal text-amber-800 transition-colors hover:enabled:border-amber-600/65 hover:enabled:bg-amber-500/10 disabled:cursor-not-allowed disabled:opacity-65";
const positiveCls =
  "border-green-600/45 bg-green-50 text-green-800 hover:enabled:border-green-600/65 hover:enabled:bg-green-100";

export default function OwnerTrustReviewBanner({ ticketId, reviewState, onVoteSubmitted }) {
  const [submitting, setSubmitting] = useState(false);
  const [answers, setAnswers] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmResolver = useRef(null);

  const confirmNoSuspiciousBehavior = () =>
    new Promise((resolve) => {
      confirmResolver.current = resolve;
      setConfirmOpen(true);
    });
  const settleConfirm = (value) => {
    confirmResolver.current?.(value);
    confirmResolver.current = null;
    setConfirmOpen(false);
  };

  const prompts = useMemo(
    () =>
      (reviewState?.prompts || [])
        .map((item) => TARGETED_PROMPTS[item.type])
        .filter(Boolean),
    [reviewState?.prompts]
  );

  if (!reviewState?.show_review_prompt) {
    return null;
  }

  const submitVote = async (optionId, comment = "") => {
    setSubmitting(true);
    try {
      await submitOwnerTrustVote(ticketId, { option_id: optionId, comment });
      toast.success("رأی شما با موفقیت ثبت شد.");
      onVoteSubmitted?.();
    } catch (error) {
      toast.error(toUserMessage(error?.message, "ثبت رأی ناموفق بود."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenericOption = async (option) => {
    if (submitting) return;
    if (option.id === 5) {
      const confirmed = await confirmNoSuspiciousBehavior();
      if (!confirmed) return;
      await submitVote(5);
      return;
    }
    await submitVote(option.id);
  };

  const handleTargetedAnswer = async (prompt, confirmed) => {
    if (submitting) return;
    const next = { ...answers, [prompt.optionId]: confirmed };
    setAnswers(next);

    const remaining = prompts.filter((item) => next[item.optionId] == null);
    if (remaining.length > 0) return;

    const yesPrompt = prompts.find((item) => next[item.optionId] === true);
    if (yesPrompt) {
      await submitVote(yesPrompt.optionId);
      return;
    }

    const confirmedNo = await confirmNoSuspiciousBehavior();
    if (!confirmedNo) {
      setAnswers({});
      return;
    }
    await submitVote(5);
  };

  const confirmModal = (
    <Modal isOpen={confirmOpen} onClose={() => settleConfirm(false)} title="تأیید">
      <div dir="rtl" className="flex flex-col gap-4">
        <p className="m-0 text-sm leading-7">آیا مطمئن هستید که این مورد را مشاهده نکرده‌اید؟</p>
        <div className="flex gap-2">
          <Button block onClick={() => settleConfirm(true)}>بله</Button>
          <Button block variant="secondary" onClick={() => settleConfirm(false)}>لغو</Button>
        </div>
      </div>
    </Modal>
  );

  if (prompts.length > 0) {
    return (
      <div className={bannerCls} role="region" aria-label="ارزیابی رفتار کاربر" dir="rtl">
        {prompts.map((prompt) => {
          const selected = answers[prompt.optionId];
          return (
            <div key={prompt.optionId} className="[&:not(:first-child)]:mt-1.5 [&:not(:first-child)]:border-t [&:not(:first-child)]:border-amber-500/25 [&:not(:first-child)]:pt-3">
              <p className={titleCls}>{prompt.title}</p>
              <p className={textCls}>{prompt.body}</p>
              <p className={questionCls}>{prompt.question}</p>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  className={classNames(optionCls, selected === true && "shadow-[0_0_0_2px_rgba(217,119,6,0.35)]")}
                  onClick={() => handleTargetedAnswer(prompt, true)}
                >
                  {prompt.yesLabel}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  className={classNames(optionCls, positiveCls, selected === false && "shadow-[0_0_0_2px_rgba(22,163,74,0.35)]")}
                  onClick={() => handleTargetedAnswer(prompt, false)}
                >
                  {prompt.noLabel}
                </button>
              </div>
            </div>
          );
        })}
        {confirmModal}
      </div>
    );
  }

  return (
    <div className={bannerCls} role="region" aria-label="ارزیابی رفتار کاربر" dir="rtl">
      <p className={titleCls}>ارزیابی رفتار کاربر</p>
      <p className={textCls}>
        فعالیت این کاربر مشکوک گزارش شده است. لطفاً فقط بر اساس تعامل واقعی خودتان مشخص کنید آیا موردی مشاهده کرده‌اید یا خیر.
      </p>
      <p className={questionCls}>
        آیا در تعامل با این کاربر مورد مشکوکی مشاهده کرده‌اید؟
      </p>
      <div className="flex flex-col gap-2">
        {GENERIC_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            disabled={submitting}
            className={classNames(optionCls, option.id === 5 && positiveCls)}
            onClick={() => handleGenericOption(option)}
          >
            {option.id}. {option.label}
          </button>
        ))}
      </div>
      {confirmModal}
    </div>
  );
}
