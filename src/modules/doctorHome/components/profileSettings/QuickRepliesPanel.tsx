import { SettingsActionRow, SettingsDone, SettingsInput, SettingsRow, SettingsSection } from '@/common/components/settings/settingsList';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquareQuote, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import {
  apiMessage,
  createQuickReply,
  deleteQuickReply,
  getQuickReplies,
  quickRepliesKey,
  updateQuickReply,
  type QuickReply,
} from '../../apis/chatSettings';
import { LoadFailed, Note, RowsSkeleton, SettingsTextArea } from './chatSettingsUi';

/** Profile «پاسخ‌های سریع»: ready-made messages the doctor inserts into a chat by typing their short name. */
export const QuickRepliesPanel = ({ onClose }: { onClose: () => void }) => {
  const queryClient = useQueryClient();
  const replies = useQuery(quickRepliesKey, getQuickReplies, { retry: false, staleTime: 0 });
  const router = useRouter();
  // The editor lives in the URL (`?qr=new|<id>`), so back (the arrow or Android's) returns to this list instead of leaving the screen.
  const param = typeof router.query.qr === 'string' ? router.query.qr : null;
  const editing: QuickReply | 'new' | null =
    param === 'new' ? 'new' : param ? (replies.data ?? []).find(reply => String(reply.id) === param) ?? null : null;
  const [shortcut, setShortcut] = useState('');
  const [content, setContent] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const startEdit = (target: QuickReply | 'new') =>
    router.push({ query: { ...router.query, qr: target === 'new' ? 'new' : String(target.id) } }, undefined, {
      shallow: true,
      scroll: false,
    });
  useEffect(() => {
    if (!editing) return;
    setShortcut(editing === 'new' ? '' : editing.shortcut);
    setContent(editing === 'new' ? '' : editing.content);
    setConfirmDelete(false);
    // Reset only when the editor opens for another reply, not on every refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [param, editing === null]);
  const finish = () => {
    queryClient.invalidateQueries(quickRepliesKey);
    router.back();
  };

  // The list behind this screen changes at once from what was just saved; the refetch only confirms it.
  const [error, setError] = useState('');
  const save = useMutation(
    () => {
      setError('');
      const input = { shortcut: shortcut.trim(), content: content.trim() };
      return editing && editing !== 'new' ? updateQuickReply(editing.id, input) : createQuickReply(input);
    },
    {
      onSuccess: () => {
        if (editing && editing !== 'new') {
          const next = { shortcut: shortcut.trim(), content: content.trim() };
          queryClient.setQueryData<QuickReply[]>(quickRepliesKey, old => (old ?? []).map(item => (item.id === editing.id ? { ...item, ...next } : item)));
        }
        finish();
      },
      onError: err => setError(apiMessage(err, 'ذخیره نشد.')),
    },
  );
  const remove = useMutation(() => deleteQuickReply((editing as QuickReply).id), {
    onSuccess: () => {
      const id = (editing as QuickReply).id;
      queryClient.setQueryData<QuickReply[]>(quickRepliesKey, old => (old ?? []).filter(item => item.id !== id));
      finish();
    },
    onError: err => setError(apiMessage(err, 'حذف نشد.')),
  });

  if (editing) {
    return (
      <div className="flex flex-col gap-3">
        <SettingsDone label="ذخیره" disabled={!shortcut.trim() || !content.trim()} loading={save.isLoading} onClick={() => save.mutate()} />
        <SettingsSection title="نام کوتاه" footer="با نوشتن همین نام در گفت‌وگو، متن پاسخ را برای ارسال می‌بینید.">
          <SettingsInput aria-label="نام کوتاه" placeholder="مثلاً: سلام" maxLength={40} value={shortcut} onValueChange={setShortcut} />
        </SettingsSection>
        <SettingsSection title="متن پاسخ" footer={error ? <span className="text-red-500">{error}</span> : undefined}>
          <SettingsTextArea
            aria-label="متن پاسخ"
            placeholder="متنی که برای بیمار فرستاده می‌شود"
            value={content}
            onChange={e => setContent(e.target.value)}
          />
        </SettingsSection>
        {editing !== 'new' && (
          <SettingsSection>
            <SettingsRow
              icon={Trash2}
              tone="danger"
              title={confirmDelete ? 'برای حذف دوباره بزنید' : 'حذف این پاسخ'}
              onClick={() => (confirmDelete ? remove.mutate() : setConfirmDelete(true))}
            />
          </SettingsSection>
        )}
      </div>
    );
  }

  if (replies.isLoading) return <RowsSkeleton rows={3} />;
  if (replies.isError) return <LoadFailed onRetry={() => replies.refetch()} />;
  const list = replies.data ?? [];
  return (
    <div className="flex flex-col gap-3">
      {list.length > 0 && (
        <SettingsSection title="پاسخ‌های شما">
          {list.map(reply => (
            <SettingsRow
              key={reply.id}
              icon={MessageSquareQuote}
              iconColor="bg-amber-500"
              title={reply.shortcut}
              subtitle={<span className="line-clamp-1">{reply.content}</span>}
              onClick={() => startEdit(reply)}
            />
          ))}
        </SettingsSection>
      )}
      <SettingsSection>
        <SettingsActionRow icon={Plus} title="افزودن پاسخ سریع" onClick={() => startEdit('new')} />
      </SettingsSection>
      {list.length === 0 && <Note>هنوز پاسخ سریعی ندارید. برای پیام‌هایی که زیاد تکرار می‌کنید، یک پاسخ آماده بسازید.</Note>}
    </div>
  );
};

export default QuickRepliesPanel;
