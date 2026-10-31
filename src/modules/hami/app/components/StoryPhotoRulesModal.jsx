/**
 * تأیید دانه‌به‌دانهٔ قوانین عکس استوری
 */

import Modal from "@/common/components/atom/modal";
import { SettingsButton } from "@/common/components/settings/settingsList";
import { toFaDigits } from "@/modules/doctorHome/components/profileSettings/chatSettingsUi";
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
      title="قوانین عکس استوری"
      name="story-photo-rules"
    >
      <div className="flex flex-col gap-3" dir="rtl">
        <div
          className="h-1 w-full overflow-hidden rounded-full bg-[#F2F2F2]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
        >
          <div className="h-full rounded-full bg-red-500 transition-[width] duration-300" style={{ width: `${progress}%` }} />
        </div>
        <p className="m-0 text-[12.5px] leading-5 text-[#767c86]">
          هشدار {toFaDigits(safeIndex + 1)} از {toFaDigits(total)} — قبل از افزودن عکس، هر مورد را جداگانه بخوانید و تأیید کنید.
        </p>

        <div key={rule.id}>
          <h3 className="m-0 mb-1 text-[15px] font-semibold leading-6 text-red-500">{rule.title}</h3>
          <p className="m-0 text-[15px] leading-7 text-[#222]">{rule.body}</p>
        </div>

        <div className="mt-1 flex flex-col gap-1">
          <SettingsButton className="!bg-red-500" onClick={onAcceptStep}>
            {isLast ? "متوجه‌ام؛ ادامه می‌دهم" : "متوجه‌ام؛ بعدی"}
          </SettingsButton>
          <SettingsButton variant="plain" onClick={onDecline}>
            انصراف
          </SettingsButton>
        </div>
      </div>
    </Modal>
  );
}
