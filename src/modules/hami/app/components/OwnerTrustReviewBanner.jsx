import { useMemo, useState } from "react";
import { submitOwnerTrustVote } from "../api/ownerTrust";
import { openConfirmModal, showAlert } from "../utils/modals";
import { showSuccessToast } from "../utils/notifications";
import "./OwnerTrustReviewBanner.css";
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

function confirmNoSuspiciousBehavior() {
  return new Promise((resolve) => {
    openConfirmModal({
      title: "تأیید",
      children: "آیا مطمئن هستید که این مورد را مشاهده نکرده‌اید؟",
      labels: { confirm: "بله", cancel: "لغو" },
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

export default function OwnerTrustReviewBanner({ ticketId, reviewState, onVoteSubmitted }) {
  const [submitting, setSubmitting] = useState(false);
  const [answers, setAnswers] = useState({});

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
      showSuccessToast("رأی شما با موفقیت ثبت شد.");
      onVoteSubmitted?.();
    } catch (error) {
      showAlert({
        title: "خطا",
        message: toUserMessage(error?.message, "ثبت رأی ناموفق بود."),
      });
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

  if (prompts.length > 0) {
    return (
      <div className="owner-trust-review-banner" role="region" aria-label="ارزیابی رفتار کاربر" dir="rtl">
        {prompts.map((prompt) => {
          const selected = answers[prompt.optionId];
          return (
            <div key={prompt.optionId} className="owner-trust-review-banner__block">
              <p className="owner-trust-review-banner__title">{prompt.title}</p>
              <p className="owner-trust-review-banner__text">{prompt.body}</p>
              <p className="owner-trust-review-banner__question">{prompt.question}</p>
              <div className="owner-trust-review-banner__yesno">
                <button
                  type="button"
                  disabled={submitting}
                  className={`owner-trust-review-banner__option${selected === true ? " is-selected" : ""}`}
                  onClick={() => handleTargetedAnswer(prompt, true)}
                >
                  {prompt.yesLabel}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  className={`owner-trust-review-banner__option owner-trust-review-banner__option--positive${selected === false ? " is-selected" : ""}`}
                  onClick={() => handleTargetedAnswer(prompt, false)}
                >
                  {prompt.noLabel}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="owner-trust-review-banner" role="region" aria-label="ارزیابی رفتار کاربر" dir="rtl">
      <p className="owner-trust-review-banner__title">ارزیابی رفتار کاربر</p>
      <p className="owner-trust-review-banner__text">
        فعالیت این کاربر مشکوک گزارش شده است. لطفاً فقط بر اساس تعامل واقعی خودتان مشخص کنید آیا موردی مشاهده کرده‌اید یا خیر.
      </p>
      <p className="owner-trust-review-banner__question">
        آیا در تعامل با این کاربر مورد مشکوکی مشاهده کرده‌اید؟
      </p>
      <div className="owner-trust-review-banner__options">
        {GENERIC_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            disabled={submitting}
            className={
              option.id === 5
                ? "owner-trust-review-banner__option owner-trust-review-banner__option--positive"
                : "owner-trust-review-banner__option"
            }
            onClick={() => handleGenericOption(option)}
          >
            {option.id}. {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
