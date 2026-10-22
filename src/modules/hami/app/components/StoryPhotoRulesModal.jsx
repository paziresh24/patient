/**
 * تأیید دانه‌به‌دانهٔ قوانین عکس استوری
 */

import { Button, Modal, Progress } from "@mantine/core";
import { STORY_PHOTO_RULES } from "../utils/storyPhotoRules";
import "./StoryPhotoRulesModal.css";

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
      opened={opened}
      onClose={onDecline}
      title="هشدار مهم — قوانین عکس استوری"
      centered
      dir="rtl"
      closeOnClickOutside={false}
      closeOnEscape
      classNames={{
        header: "story-photo-rules-modal__header",
        content: "story-photo-rules-modal__content",
        body: "story-photo-rules-modal__body",
      }}
    >
      <div className="story-photo-rules-modal">
        <p className="story-photo-rules-modal__intro">
          قبل از افزودن عکس، هر مورد را جداگانه بخوانید و تأیید کنید.
        </p>

        <Progress value={progress} size="sm" radius="xl" color="red" className="story-photo-rules-modal__progress" />
        <div className="story-photo-rules-modal__step-label">
          هشدار {safeIndex + 1} از {total}
        </div>

        <div className="story-photo-rules-modal__card" key={rule.id}>
          <h3 className="story-photo-rules-modal__title">{rule.title}</h3>
          <p className="story-photo-rules-modal__text">{rule.body}</p>
        </div>

        <div className="story-photo-rules-modal__actions">
          <Button variant="default" onClick={onDecline}>
            انصراف
          </Button>
          <Button color="red" onClick={onAcceptStep}>
            {isLast ? "متوجه‌ام؛ ادامه می‌دهم" : "متوجه‌ام؛ بعدی"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
