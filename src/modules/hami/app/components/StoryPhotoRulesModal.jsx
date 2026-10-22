/**
 * تأیید دانه‌به‌دانهٔ قوانین عکس استوری
 */

import Modal from "@/common/components/atom/modal";
import Button from "@/common/components/atom/button";
import { STORY_PHOTO_RULES } from "../utils/storyPhotoRules";

/**
 * @param {{
 *   opened: boolean,
 *   stepIndex: number,
 *   onAcceptStep: () => void,
 *   onDecline: () => void,
 * }} props
 */
export default function StoryPhotoRulesModal({
  opened,
  stepIndex,
  onAcceptStep,
  onDecline,
}) {
  const total = STORY_PHOTO_RULES.length;
  const safeIndex = Math.min(Math.max(stepIndex, 0), Math.max(total - 1, 0));
  const rule = STORY_PHOTO_RULES[safeIndex];
  const isLast = safeIndex >= total - 1;
  const progress = total > 0 ? ((safeIndex + 1) / total) * 100 : 0;

  if (!rule) return null;

  return (
    <Modal
      isOpen={opened}
      onClose={onDecline}
      title={<span className="text-red-700">هشدار مهم — قوانین عکس استوری</span>}
      name="story-photo-rules"
    >
      <div className="flex flex-col gap-3.5" dir="rtl">
        <p className="m-0 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-semibold leading-[1.7] text-red-800">
          قبل از افزودن عکس، هر مورد را جداگانه بخوانید و تأیید کنید.
        </p>

        <div
          className="mt-0.5 h-2 w-full overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
        >
          <div className="h-full rounded-full bg-red-600 transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
        <div className="text-xs font-bold tracking-[0.01em] text-red-700">
          هشدار {safeIndex + 1} از {total}
        </div>

        <div className="rounded-2xl border border-red-300 bg-red-50 p-4" key={rule.id}>
          <h3 className="m-0 mb-2 text-md font-extrabold text-red-800">{rule.title}</h3>
          <p className="m-0 text-[0.95rem] font-medium leading-[1.85] text-slate-800">{rule.body}</p>
        </div>

        <div className="mt-1 flex flex-wrap justify-start gap-2.5">
          <Button type="button" variant="secondary" size="sm" onClick={onDecline}>
            انصراف
          </Button>
          <Button type="button" theme="error" size="sm" onClick={onAcceptStep}>
            {isLast ? "متوجه‌ام؛ ادامه می‌دهم" : "متوجه‌ام؛ بعدی"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
