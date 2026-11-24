import { MoreMenu } from './MoreMenu';
import { TEXT } from './styles';
import type { ReviewReply } from '../types';
import { formatReplyAge } from '../utils/format';

/** The doctor's own reply, inside the review card; ⋮ offers edit / delete. */
export const ReplyBox = ({ reply, onEdit, onDelete }: { reply: ReviewReply; onEdit: () => void; onDelete: () => void }) => {
  const age = formatReplyAge(reply.createdAt);
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-white px-4 py-3" data-testid="reply-box">
      <div className="-me-4 flex items-center justify-between gap-2 text-sm text-[#6c757d]">
        <span>
          <strong className="font-bold text-[#2b2f33]">پاسخ شما</strong>
          {age ? ` · ${age}` : ''}
        </span>
        <MoreMenu
          label="گزینه‌های پاسخ"
          className="-my-2 self-center"
          actions={[
            { label: 'ویرایش', onSelect: onEdit },
            { label: 'حذف', danger: true, onSelect: onDelete },
          ]}
        />
      </div>
      <p className={`${TEXT} whitespace-pre-line`}>{reply.description}</p>
    </div>
  );
};
